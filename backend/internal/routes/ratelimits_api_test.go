package routes

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/Foodstream-io/etchebest/internal/auth"
	"github.com/Foodstream-io/etchebest/internal/modules/user"
	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

const apiLimitsSecret = "api-limits-test-secret"

// apiLimitsApp is the real router on a database that only has the users: authentication works, and a request it
// lets through fails further on (no room, no table), which these tests tell from a 429.
func apiLimitsApp(t *testing.T) (r *gin.Engine, tokenOf func(id string) string) {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_DSN")
	if dsn == "" {
		t.Skip("TEST_DATABASE_DSN not set: skipping the Postgres integration test")
	}
	admin, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	err = admin.Exec("DROP SCHEMA IF EXISTS routes_api_limits_test CASCADE; CREATE SCHEMA routes_api_limits_test").Error
	if sqlDB, e := admin.DB(); e == nil {
		_ = sqlDB.Close()
	}
	if err != nil {
		t.Fatal(err)
	}
	db, err := gorm.Open(postgres.Open(dsn+" search_path=routes_api_limits_test"), &gorm.Config{DisableForeignKeyConstraintWhenMigrating: true})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if sqlDB, err := db.DB(); err == nil {
			_ = sqlDB.Close()
		}
	})
	if err := db.AutoMigrate(&user.User{}); err != nil {
		t.Fatal(err)
	}

	t.Setenv("DEV_MODE", "") // the production limits
	gin.SetMode(gin.TestMode)
	r = gin.New()
	r.Use(gin.CustomRecoveryWithWriter(io.Discard, func(c *gin.Context, _ any) { c.AbortWithStatus(http.StatusInternalServerError) }))
	Routes(r, db, apiLimitsSecret, "", "")

	tokenOf = func(id string) string {
		t.Helper()
		u := user.User{ID: id, Email: id + "@example.com", Username: id, Password: "x", Role: user.USER, IsAccountVerified: true}
		if err := db.FirstOrCreate(&u, user.User{ID: id}).Error; err != nil {
			t.Fatal(err)
		}
		token, err := auth.GenerateJWT(&u, []byte(apiLimitsSecret))
		if err != nil {
			t.Fatal(err)
		}
		return token
	}
	return r, tokenOf
}

func asUser(r *gin.Engine, method, path, token string) int {
	req := httptest.NewRequest(method, path, strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w.Code
}

// Every signed-in route that costs something each time is limited per account: past its number the account gets
// 429, and another account does not.
func TestTheCostlySignedInRoutesAreLimitedPerAccount(t *testing.T) {
	r, tokenOf := apiLimitsApp(t)

	for _, tc := range []struct {
		name  string
		limit int
		calls [][2]string // method and path, used in turn
	}{
		{"renegotiation poll", 150, [][2]string{{http.MethodGet, "/api/webrtc/offers/next?roomId=r"}}},
		{"renegotiation answer", 60, [][2]string{{http.MethodPost, "/api/webrtc/answer?roomId=r"}}},
		{"ICE candidate", 200, [][2]string{{http.MethodPost, "/api/ice?roomId=r"}}},
		{"WebRTC join", 30, [][2]string{{http.MethodPost, "/api/webrtc?roomId=r"}}},
		{"WebSocket ticket", 30, [][2]string{{http.MethodPost, "/api/webrtc/ws-ticket"}}},
		{"reserve", 30, [][2]string{{http.MethodPost, "/api/rooms/r/reserve"}}},
		{"cancel reservation", 60, [][2]string{{http.MethodDelete, "/api/rooms/r/reserve"}}},
		{"room creation", 20, [][2]string{{http.MethodPost, "/api/rooms"}}},
		{"kick", 60, [][2]string{{http.MethodPost, "/api/rooms/r/kick"}}},
		{"disconnect", 60, [][2]string{{http.MethodPost, "/api/rooms/r/disconnect"}}},
		{"chat message", 30, [][2]string{{http.MethodPost, "/api/rooms/r/chat"}}},
		{"image upload", 30, [][2]string{{http.MethodPost, "/api/uploads/image"}}},
		// Not a Marmiton page: refused before any fetch, which keeps the test offline.
		{"recipe import", 20, [][2]string{{http.MethodGet, "/api/scrape/marmiton?url=https://example.com/"}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// Fresh accounts per route: the limits are per route, and this keeps each case on its own.
			key := strings.NewReplacer(" ", "-").Replace(tc.name)
			alice, bob := tokenOf("alice-"+key), tokenOf("bob-"+key)

			for i := 0; i < tc.limit; i++ {
				call := tc.calls[i%len(tc.calls)]
				if code := asUser(r, call[0], call[1], alice); code == http.StatusTooManyRequests || code == http.StatusUnauthorized {
					t.Fatalf("call %d (%s %s): %d before the limit", i+1, call[0], call[1], code)
				}
			}
			for _, call := range tc.calls {
				if code := asUser(r, call[0], call[1], alice); code != http.StatusTooManyRequests {
					t.Fatalf("%s %s past the limit: %d, want 429", call[0], call[1], code)
				}
				if code := asUser(r, call[0], call[1], bob); code == http.StatusTooManyRequests {
					t.Fatalf("%s %s for another account: 429, want its own allowance", call[0], call[1])
				}
			}
		})
	}
}

// Using up the budget of an action never stops the user from undoing it: cancelling a reservation and leaving a
// room count apart from reserving and kicking.
func TestReleasingIsNotBlockedByTheBudgetOfTheActionItUndoes(t *testing.T) {
	r, tokenOf := apiLimitsApp(t)
	alice := tokenOf("alice-releases")
	for _, tc := range []struct{ spend, release [2]string }{
		{[2]string{http.MethodPost, "/api/rooms/r/reserve"}, [2]string{http.MethodDelete, "/api/rooms/r/reserve"}},
		{[2]string{http.MethodPost, "/api/rooms/r/kick"}, [2]string{http.MethodPost, "/api/rooms/r/disconnect"}},
	} {
		spent := false
		for i := 0; i < 100 && !spent; i++ {
			spent = asUser(r, tc.spend[0], tc.spend[1], alice) == http.StatusTooManyRequests
		}
		if !spent {
			t.Fatalf("%s %s: never limited", tc.spend[0], tc.spend[1])
		}
		if code := asUser(r, tc.release[0], tc.release[1], alice); code == http.StatusTooManyRequests {
			t.Fatalf("%s %s once %s %s is used up: 429", tc.release[0], tc.release[1], tc.spend[0], tc.spend[1])
		}
	}
}

// The recipe import makes the server fetch a page: it was public, so anybody could have it fetch Marmiton for them.
func TestTheRecipeImportNeedsASignedInUser(t *testing.T) {
	r, _ := apiLimitsApp(t)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/scrape/marmiton?url=https://www.marmiton.org/recettes/x.aspx", nil))
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous recipe import: %d, want 401", w.Code)
	}
}
