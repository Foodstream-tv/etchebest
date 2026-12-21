package main

import (
	"context"
	"errors"
	"fmt"
	"github.com/Foodstream-io/etchebest/internal/db"
	"github.com/Foodstream-io/etchebest/internal/hls"
	"github.com/Foodstream-io/etchebest/internal/httpx"
	"github.com/Foodstream-io/etchebest/internal/middleware"
	"github.com/Foodstream-io/etchebest/internal/modules/account"
	"github.com/Foodstream-io/etchebest/internal/modules/activity"
	"github.com/Foodstream-io/etchebest/internal/modules/audit"
	"github.com/Foodstream-io/etchebest/internal/modules/chat"
	"github.com/Foodstream-io/etchebest/internal/modules/country"
	"github.com/Foodstream-io/etchebest/internal/modules/dish"
	"github.com/Foodstream-io/etchebest/internal/modules/live"
	"github.com/Foodstream-io/etchebest/internal/modules/room"
	"github.com/Foodstream-io/etchebest/internal/modules/tag"
	"github.com/Foodstream-io/etchebest/internal/modules/user"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	_ "github.com/Foodstream-io/etchebest/docs"
	"github.com/Foodstream-io/etchebest/internal/routes"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// @title           Etchebest API
// @version         1.0
// @description     API for Etchebest video streaming platform
// @termsOfService  http://swagger.io/terms/

// @contact.name   API Support
// @contact.email  mohamme@molaryy.fr

// @host      localhost:8081
// @BasePath  /

// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
// @description Type "Bearer" followed by a space and JWT token.
func main() {
	db, err := db.InitDB()
	if err != nil {
		log.Fatal(err)
	}

	// Same as gin.Default() but the access log never contains query strings (the WebSocket token).
	r := gin.New()
	r.Use(middleware.AccessLogger(), gin.Recovery())
	// The address a limit counts is the client's: only a proxy named here (nginx in front of the server) is believed
	// about it; with none named, the connection's own address is used and no header can change it.
	if err := r.SetTrustedProxies(httpx.TrustedProxies(os.Getenv("TRUSTED_PROXIES"))); err != nil {
		log.Fatalf("TRUSTED_PROXIES: %v", err)
	}

	port := os.Getenv("BACKEND_PORT")
	if port == "" {
		log.Fatal("BACKEND_PORT is not set in the environment")
	}

	fmt.Printf("Listening on port %s\n", port)
	jwtKey := os.Getenv("JWT_SECRET")
	if jwtKey == "" {
		log.Fatal("JWT_SECRET is not set in the environment")
	}

	stunServerURL := os.Getenv("STUN_SERVER_URL")
	if stunServerURL == "" {
		log.Fatal("STUN_SERVER_URL env variable not set")
	}

	if err := room.ValidateWebRTCConfig(); err != nil {
		log.Fatalf("invalid WebRTC configuration: %v", err)
	}
	if err := hls.ValidateConfig(); err != nil {
		log.Fatalf("invalid HLS configuration: %v", err)
	}

	webrtcIP := os.Getenv("WEBRTC_IP")
	if webrtcIP == "" {
		webrtcIP = "127.0.0.1" // default for local development
		log.Printf("WEBRTC_IP not set, defaulting to %s", webrtcIP)
	}
	// Remote clients (phones, other PCs) can only reach the media server through this address:
	// with a loopback value ICE succeeds only for a browser on the same machine and fails silently
	// for everybody else.
	if ip := net.ParseIP(webrtcIP); ip != nil && ip.IsLoopback() {
		log.Printf("WARNING: WEBRTC_IP=%s is a loopback address. Only clients running on this machine can "+
			"publish or watch over WebRTC. Set WEBRTC_IP to the server's LAN or public IP for phones and other devices.", webrtcIP)
	}

	var migrateModels = []any{
		&user.User{},
		&user.VerificationCode{},
		&user.PasswordResetToken{},
		&room.Room{},
		&country.Country{},
		&dish.Dish{},
		&live.Live{},
		&tag.Tag{},
		&chat.Chat{},
		&activity.Activity{},
		&audit.Entry{},
		&live.RecordingConsent{},
	}

	if err := db.AutoMigrate(migrateModels...); err != nil {
		log.Fatal(err)
	}

	// Ensure case-insensitive unique indexes on users
	_ = db.Exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_lower_email ON users (LOWER(email));").Error
	_ = db.Exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_lower_username ON users (LOWER(username));").Error

	// Ensure ADMIN accounts are verified
	db.Model(&user.User{}).Where("role = ? AND is_account_verified = ?", user.ADMIN, false).Update("is_account_verified", true)

	// One-time codes and reset tokens hold the email address: do not keep them once useless.
	if n, err := account.DiscardLegacySecrets(db); err != nil {
		log.Printf("[PURGE] legacy clear-text codes: %v", err)
	} else if n > 0 {
		log.Printf("[PURGE] discarded %d verification code(s) / reset token(s) stored in clear", n)
	}
	// Before the HLS janitor: it would delete the recordings of interrupted lives as orphans.
	room.ReconcileOnBoot(db)
	// After the reconciliation, which ends the lives a restart interrupted: they would count as active.
	if err := live.EnsureActiveLiveIndex(db); err != nil {
		log.Printf("[LIVE] one-active-live index not created (a user still holds several active lives?): %v", err)
	}
	// Every minute: it also ends the lives whose host never connected, which are listed as live meanwhile.
	room.StartScheduledLivesJanitor(context.Background(), db, time.Minute)
	audit.StartPurgeLoop(context.Background(), db, 24*time.Hour)
	hls.StartJanitor(context.Background())
	account.StartPurgeLoop(context.Background(), db, time.Hour)
	// Free the slots of people who reserved or started joining a running live and never connected.
	room.StartGhostReaper(context.Background(), db, 30*time.Second)

	routes.Routes(r, db, jwtKey, stunServerURL, webrtcIP)

	srv := httpx.NewServer(":"+port, r, httpx.DefaultServerTimeouts)
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	<-ctx.Done()
	stop() // a second signal kills the process at once
	shutdown(srv, db)
}

// shutdown stops taking requests, then ends the running lives with their replays, so that a restart or a
// deployment does not cut them. Docker kills the process after stop_grace_period (docker-compose).
func shutdown(srv *http.Server, db *gorm.DB) {
	log.Println("stopping: no new request, ending the running lives")
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Printf("HTTP shutdown: %v", err)
	}
	log.Printf("stopped: %d live(s) ended", room.EndRunningLives(db))
}
