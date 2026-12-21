package routes

import (
	"log"
	"net/http"
	"os"

	"github.com/Foodstream-io/etchebest/internal/modules/chat"

	"github.com/Foodstream-io/etchebest/internal/modules/account"
	"github.com/Foodstream-io/etchebest/internal/modules/activity"
	"github.com/Foodstream-io/etchebest/internal/modules/audit"
	"github.com/Foodstream-io/etchebest/internal/modules/discover"
	"github.com/Foodstream-io/etchebest/internal/modules/live"
	"github.com/Foodstream-io/etchebest/internal/modules/room"
	"github.com/Foodstream-io/etchebest/internal/modules/scrape"
	"github.com/Foodstream-io/etchebest/internal/modules/search"
	"github.com/Foodstream-io/etchebest/internal/modules/upload"
	"github.com/Foodstream-io/etchebest/internal/modules/user"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"

	"github.com/Foodstream-io/etchebest/internal/auth"
	"github.com/Foodstream-io/etchebest/internal/hls"
	"github.com/Foodstream-io/etchebest/internal/middleware"
	"gorm.io/gorm"

	"github.com/gin-gonic/gin"
)

func Routes(r *gin.Engine, db *gorm.DB, jwtToken string, stunServerURL string, webrtcIP string) {
	r.Use(middleware.CorsHandler())
	bJwtToken := []byte(jwtToken)
	const usersMePath = "/users/me"
	const (
		defaultBodyLimit = 1 << 20 // JSON bodies are a few KB; this is a ceiling, not a target
		uploadBodyLimit  = 6 << 20 // 5 MB image plus the multipart framing
		chatBodyLimit    = 8 << 10 // 500 characters, each at worst a 12-byte \uXXXX\uXXXX escape
		iceBodyLimit     = 2 << 10 // one ICE candidate is a few hundred bytes
	)
	const uploadImageRoute = "/uploads/image" // registered below on the /api group; the default limit exempts the same path
	// Every body is capped; routes that need a different limit say so below (uploads are exempt here).
	r.Use(middleware.LimitBody(defaultBodyLimit, "/api"+uploadImageRoute))

	// Get OAuth configuration from environment
	googleClientID := os.Getenv("GOOGLE_CLIENT_ID")
	googleClientSecret := os.Getenv("GOOGLE_CLIENT_SECRET")
	googleRedirectURI := os.Getenv("GOOGLE_REDIRECT_URI")
	if len(auth.MobileGoogleClientIDs()) == 0 {
		log.Print("warning: neither GOOGLE_CLIENT_ID nor GOOGLE_MOBILE_CLIENT_IDS is set: the mobile Google sign-in is refused")
	}

	// facebookAppID := os.Getenv("FACEBOOK_APP_ID")
	// facebookAppSecret := os.Getenv("FACEBOOK_APP_SECRET")
	// facebookRedirectURI := os.Getenv("FACEBOOK_REDIRECT_URI")

	// Health check / root endpoint
	r.GET("/", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "ok",
			"message": "Etchebest API is running",
			"version": "1.0",
		})
	})

	// Swagger documentation (public access)
	r.GET("/api/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	api := r.Group("/api")
	api.Use(middleware.AuthMiddleware(bJwtToken, db))

	// Signed-in routes that cost something each time are limited per account (see ratelimits.go).
	apiLimits := newAPIRateLimits()

	admin := api.Group("/admin")
	// Journal first: refused attempts (a non-admin probing /admin) are worth keeping too.
	admin.Use(audit.Middleware(db), middleware.RequireRole(user.ADMIN))
	admin.GET("/audit-logs", audit.List(db))

	// Authentication: every route that can be tried over and over is rate limited (see ratelimits.go).
	limits := newAuthRateLimits()
	r.POST("/api/register", limits.register, auth.Register(db))
	r.POST("/api/verify", limits.verify, auth.VerifyCode(db, bJwtToken))
	r.POST("/api/auth/verify", limits.verify, auth.VerifyCode(db, bJwtToken))
	r.POST("/api/resend-code", limits.resend, auth.ResendVerificationCode(db))
	r.POST("/api/auth/resend-code", limits.resend, auth.ResendVerificationCode(db))
	r.POST("/api/login", limits.login, auth.Login(db, bJwtToken))
	r.POST("/api/forgot-password", limits.forgot, auth.ForgotPassword(db))
	r.POST("/api/auth/forgot-password", limits.forgot, auth.ForgotPassword(db))
	r.POST("/api/reset-password", limits.reset, auth.ResetPassword(db))
	r.POST("/api/auth/reset-password", limits.reset, auth.ResetPassword(db))

	// OAuth endpoints (public access)
	r.GET("/api/auth/google", auth.GoogleStartAuth(googleClientID, googleRedirectURI))
	r.GET("/api/auth/google/callback", limits.googleBrowser, auth.GoogleCallback(db, bJwtToken, googleClientID, googleClientSecret, googleRedirectURI))
	r.POST("/api/auth/google/callback", limits.google, auth.GoogleCallback(db, bJwtToken, googleClientID, googleClientSecret, googleRedirectURI))
	r.POST("/api/auth/logout", auth.Logout())
	r.GET("/api/auth/logout", auth.Logout())

	// if facebookAppID != "" && facebookAppSecret != "" && facebookRedirectURI != "" {
	// 	r.GET("/api/auth/facebook/callback", auth.FacebookCallback(db, bJwtToken, facebookAppID, facebookAppSecret, facebookRedirectURI))
	// 	r.POST("/api/auth/facebook/callback", auth.FacebookCallback(db, bJwtToken, facebookAppID, facebookAppSecret, facebookRedirectURI))
	// }

	// OAuth Mobile endpoints (public access)
	r.POST("/api/auth/google/mobile", limits.google, auth.GoogleMobileCallback(db, bJwtToken))
	// r.POST("/api/auth/facebook/mobile", auth.FacebookMobileCallback(db, bJwtToken))

	// User
	admin.GET("/users", user.GetAllUsers(db))
	admin.PATCH("/users/:userId", user.UpdateUserById(db))
	admin.DELETE("/users/:userId", account.DeleteUserById(db))
	admin.POST("/users/:userId/ban", user.BanUserById(db))
	admin.POST("/users/:userId/unban", user.UnbanUserById(db))
	admin.PATCH("/users/:userId/status", user.UpdateUserStatusById(db))
	api.GET(usersMePath, user.GetMe(db))
	api.PATCH(usersMePath, user.UpdateCurrentUser(db))
	api.PATCH(usersMePath+"/password", user.UpdateCurrentPassword(db, auth.NewSessionIssuer(bJwtToken)))
	api.DELETE(usersMePath, account.DeleteCurrentUser(db))
	api.GET(usersMePath+"/export", account.ExportMe(db))
	api.POST("/users/follow/:userId", user.FollowUser(db))
	api.POST("/users/unfollow/:userId", user.UnfollowUser(db))
	api.GET("/users/:userId/is-following", user.IsFollowingUser(db))
	api.GET("/users/:userId/followers", user.GetUserFollowers(db))
	api.GET("/users/:userId/following", user.GetUserFollowing(db))
	api.GET("/search", search.GlobalSearch(db))
	api.GET("/users/:userId", user.GetUserById(db))
	api.GET("/users/me/activities", activity.GetMyActivities(db))
	api.GET("/users/me/scheduled-live", live.GetMyScheduledLive(db))

	// Rooms
	api.GET("/rooms", room.GetAllRooms(db))
	api.GET("/rooms/:roomId", room.GetRoom(db))
	api.POST("/rooms", apiLimits.createRoom, room.CreateNewRoom(db))
	api.POST("/rooms/:roomId/reserve", apiLimits.reserve, room.ReserveRoom(db))
	api.DELETE("/rooms/:roomId/reserve", apiLimits.cancelReserve, room.CancelReserveRoom(db))
	api.POST("/rooms/:roomId/disconnect", apiLimits.leave, room.HandleDisconnect(db))
	api.POST("/rooms/:roomId/kick", apiLimits.kick, room.KickParticipant(db))
	api.DELETE("/lives/:id", live.DeleteLive(db))
	api.POST("/lives/:id/replay/removal", live.RemoveReplay(db))
	api.PATCH("/lives/:id/tags", live.UpdateLiveTags(db))

	// Chat
	api.GET("/rooms/:roomId/chat", chat.GetAllChatsByRoom(db))
	api.POST("/rooms/:roomId/chat", apiLimits.chat, middleware.LimitBody(chatBodyLimit), chat.CreateNewChat(db))
	admin.DELETE("/rooms/:roomId/chats/:chatId", chat.DeleteChat(db))

	// WebRTC - the WebSocket handshake cannot carry the session: the client asks for a one-time
	// ticket (authenticated as usual), then opens /api/webrtc/offers?ticket=...
	wsTickets := middleware.NewWSTickets()
	api.POST("/webrtc/ws-ticket", apiLimits.wsTicket, middleware.IssueWSTicket(wsTickets))
	r.GET("/api/webrtc/offers", middleware.WSTicketAuth(wsTickets), room.HandleWebSocketOffer(db))
	api.POST("/webrtc", apiLimits.join, room.HandleWebRTC(db, stunServerURL, webrtcIP))
	api.GET("/webrtc/offers/next", apiLimits.poll, room.PollRenegotiationOffer(db))
	api.POST("/webrtc/answer", apiLimits.answer, room.HandleRenegotiationAnswer(db))
	api.POST("/ice", apiLimits.ice, middleware.LimitBody(iceBodyLimit), room.HandleICECandidate(db))

	// Image Uploads
	api.POST(uploadImageRoute, apiLimits.upload, middleware.LimitBody(uploadBodyLimit), upload.UploadImage())
	// Served under the type their extension gives (set from the file's content at upload): a browser must not guess another.
	uploads := r.Group("/api/uploads", func(c *gin.Context) { c.Header("X-Content-Type-Options", "nosniff") })
	uploads.Static("/", upload.Dir)

	// HLS - public access (video players can't send Authorization headers)
	hlsGroup := r.Group("/api/hls", middleware.MediaHeaders(true))
	// watch the stream -> video.src = `/api/hls/${roomId}/master.m3u8`; media playlists are a sliding window
	hlsGroup.GET("/*filepath", hls.ServeLive())
	hlsGroup.HEAD("/*filepath", hls.ServeLive())

	// Discover (public)
	r.GET("/api/discover", discover.GetDiscover(db))
	r.GET("/api/discover/categories", discover.GetCategories(db))
	r.GET("/api/discover/categories/:id/lives", discover.GetCategoryLives(db))
	r.GET("/api/lives", live.GetLives(db))
	r.GET("/api/lives/:roomId", live.GetLiveByRoomID(db))
	replaysGroup := r.Group("/replays-storage", middleware.MediaHeaders(false))
	// Not a plain static folder: a replay that was removed, or whose live was deleted, is no longer served.
	replaysGroup.GET("/*filepath", live.ServeReplay(db))
	replaysGroup.HEAD("/*filepath", live.ServeReplay(db))
	// Signed in and limited: each call makes the server fetch a page (the Studio, web and mobile, is signed in).
	api.GET("/scrape/marmiton", apiLimits.scrape, scrape.ScrapeMarmiton())

	// Not found
	r.NoRoute(func(c *gin.Context) {
		c.JSON(http.StatusNotFound, gin.H{
			"message": "the endpoint that you are trying to reach doesn't exist",
		})
	})
}
