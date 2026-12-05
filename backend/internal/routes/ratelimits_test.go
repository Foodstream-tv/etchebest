package routes

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// The routes are built with no database: a request that gets past its limit panics in its handler and is turned
// into a 500 by the recovery, which is all these tests need to tell it from a 429.
func rateLimitedApp(t *testing.T) *gin.Engine {
	t.Helper()
	t.Setenv("DEV_MODE", "") // the production limits, not the relaxed ones of development
	t.Setenv("GOOGLE_CLIENT_ID", "")
	t.Setenv("GOOGLE_MOBILE_CLIENT_IDS", "")
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(gin.CustomRecoveryWithWriter(io.Discard, func(c *gin.Context, _ any) { c.AbortWithStatus(http.StatusInternalServerError) }))
	_ = r.SetTrustedProxies(nil)
	Routes(r, nil, "test-secret", "", "")
	return r
}

func post(r *gin.Engine, path, body, remote string) int {
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.RemoteAddr = remote
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w.Code
}

// attempts sends n requests and returns how many were refused with 429.
func attempts(r *gin.Engine, path, body, remote string, n int) (refused int, lastStatus int) {
	for i := 0; i < n; i++ {
		lastStatus = post(r, path, body, remote)
		if lastStatus == http.StatusTooManyRequests {
			refused++
		}
	}
	return refused, lastStatus
}

func TestSigningInIsLimitedPerAccountAndAddress(t *testing.T) {
	r := rateLimitedApp(t)
	const body = `{"email":"victim@example.com","password":"wrong-password"}`

	if refused, _ := attempts(r, "/api/login", body, "198.51.100.66:1", 5); refused != 0 {
		t.Fatalf("the first 5 attempts must not be refused, %d were", refused)
	}
	if code := post(r, "/api/login", body, "198.51.100.66:1"); code != http.StatusTooManyRequests {
		t.Fatalf("6th attempt on one account from one address: %d, want 429", code)
	}
	// The owner, from another address, is not locked out by that stranger.
	if code := post(r, "/api/login", body, "192.0.2.10:1"); code == http.StatusTooManyRequests {
		t.Fatal("another address on the same account must not be refused by the stranger's attempts")
	}
	// The same stranger on another account has a count of its own.
	if code := post(r, "/api/login", `{"email":"other@example.com","password":"wrong-password"}`, "198.51.100.66:1"); code == http.StatusTooManyRequests {
		t.Fatal("another account from the same address has its own count")
	}
}

func TestGuessingOneAccountFromManyAddressesIsStoppedToo(t *testing.T) {
	r := rateLimitedApp(t)
	const body = `{"email":"victim@example.com","password":"wrong-password"}`
	var refused int
	for i := 0; i < 25; i++ { // a different address every time: only the account rule can see them
		if post(r, "/api/login", body, "203.0.113."+itoa(i+1)+":1") == http.StatusTooManyRequests {
			refused++
		}
	}
	if refused == 0 {
		t.Fatal("25 attempts on one account from 25 addresses must hit the account limit")
	}
}

func TestOneAddressTryingManyAccountsIsStopped(t *testing.T) {
	r := rateLimitedApp(t)
	var refused int
	for i := 0; i < 70; i++ { // 60 are allowed per address
		body := `{"email":"user` + itoa(i) + `@example.com","password":"wrong-password"}`
		if post(r, "/api/login", body, "198.51.100.66:1") == http.StatusTooManyRequests {
			refused++
		}
	}
	if refused == 0 {
		t.Fatal("70 accounts tried from one address must hit the address limit")
	}
}

func TestTheTwoPathsOfARouteShareTheirLimit(t *testing.T) {
	r := rateLimitedApp(t)
	const body = `{"email":"someone@example.com","code":"123456"}`
	for i := 0; i < 10; i++ { // 10 are allowed per address and account: split between both paths
		path := "/api/verify"
		if i%2 == 1 {
			path = "/api/auth/verify"
		}
		if code := post(r, path, body, "198.51.100.66:1"); code == http.StatusTooManyRequests {
			t.Fatalf("attempt %d refused too early", i+1)
		}
	}
	for _, path := range []string{"/api/verify", "/api/auth/verify"} {
		if code := post(r, path, body, "198.51.100.66:1"); code != http.StatusTooManyRequests {
			t.Fatalf("%s after the shared limit: %d, want 429", path, code)
		}
	}
}

func TestMailSendingRoutesAreLimitedPerAddressOfTheMail(t *testing.T) {
	r := rateLimitedApp(t)
	for _, tc := range []struct{ name, path, body string }{
		{"forgot password", "/api/forgot-password", `{"email":"victim@example.com"}`},
		{"forgot password (second path)", "/api/auth/forgot-password", `{"email":"victim@example.com"}`},
		{"resend code", "/api/resend-code", `{"email":"victim@example.com"}`},
		{"register", "/api/register", `{"email":"victim@example.com","password":"Password123@","firstName":"Jo","lastName":"Doe","username":"jodoe","ageConfirmed":true}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// Each attempt comes from another address: only the limit on the mail itself can stop them.
			var refused int
			for i := 0; i < 6; i++ {
				if post(r, tc.path, tc.body, "203.0.113."+itoa(100+i)+":1") == http.StatusTooManyRequests {
					refused++
				}
			}
			if refused == 0 {
				t.Fatal("6 requests for one mail address from 6 addresses must reach the limit on that address")
			}
		})
	}
}

func TestTheResetAndTheGoogleSignInAreLimitedPerAddress(t *testing.T) {
	r := rateLimitedApp(t)
	if refused, _ := attempts(r, "/api/reset-password", `{"token":"x","password":"Password123@"}`, "198.51.100.66:1", 12); refused == 0 {
		t.Fatal("12 reset attempts from one address must hit the limit")
	}
	if refused, _ := attempts(r, "/api/auth/google/mobile", `{"access_token":"x"}`, "198.51.100.66:1", 32); refused == 0 {
		t.Fatal("32 Google sign-in attempts from one address must hit the limit")
	}
}

func TestDevelopmentRelaxesTheLimitsButKeepsThem(t *testing.T) {
	dev := rateLimitedApp(t)
	t.Setenv("DEV_MODE", "true") // read when the limits are built, so a second app gets the development ones
	dev = func() *gin.Engine {
		r := gin.New()
		r.Use(gin.CustomRecoveryWithWriter(io.Discard, func(c *gin.Context, _ any) { c.AbortWithStatus(http.StatusInternalServerError) }))
		_ = r.SetTrustedProxies(nil)
		Routes(r, nil, "test-secret", "", "")
		return r
	}()

	const body = `{"email":"dev@example.com","password":"wrong-password"}`
	if refused, _ := attempts(dev, "/api/login", body, "192.0.2.1:1", 20); refused != 0 {
		t.Fatalf("in development 20 attempts are within the relaxed limit, %d were refused", refused)
	}
	if refused, _ := attempts(dev, "/api/login", body, "192.0.2.1:1", 40); refused == 0 {
		t.Fatal("development still has a limit")
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var digits []byte
	for ; n > 0; n /= 10 {
		digits = append([]byte{byte('0' + n%10)}, digits...)
	}
	return string(digits)
}

// The limit counts the account the handler will look up, however the body is written.
func TestTheLimitCannotBeEscapedByHowTheBodyIsWritten(t *testing.T) {
	r := rateLimitedApp(t)

	t.Run("verify: a userId with a new junk e-mail each time", func(t *testing.T) {
		var refused int
		for i := 0; i < 14; i++ { // 10 are allowed per address and account
			body := `{"userId":"victim-id","email":"junk` + itoa(i) + `@example.com","code":"000000"}`
			if post(r, "/api/verify", body, "198.51.100.66:1") == http.StatusTooManyRequests {
				refused++
			}
		}
		if refused == 0 {
			t.Fatal("changing the e-mail next to the same userId must not give a new allowance")
		}
	})

	t.Run("resend: the same, from many addresses", func(t *testing.T) {
		var refused int
		for i := 0; i < 6; i++ { // 3 are allowed per account whatever the address
			body := `{"userId":"victim-id-2","email":"junk` + itoa(i) + `@example.com"}`
			if post(r, "/api/resend-code", body, "203.0.113."+itoa(100+i)+":1") == http.StatusTooManyRequests {
				refused++
			}
		}
		if refused == 0 {
			t.Fatal("changing the e-mail next to the same userId must not give a new allowance")
		}
	})

	t.Run("login: the name of the field in another case", func(t *testing.T) {
		var refused int
		for i := 0; i < 8; i++ { // 5 are allowed per address and account; the handler reads EMAIL as the victim's
			body := `{"email":"junk` + itoa(i) + `@example.com","EMAIL":"victim@example.com","password":"wrong"}`
			if post(r, "/api/login", body, "198.51.100.77:1") == http.StatusTooManyRequests {
				refused++
			}
		}
		if refused == 0 {
			t.Fatal("a second spelling of the field must not give a new allowance")
		}
	})

	t.Run("login: data after the JSON value", func(t *testing.T) {
		var refused int
		for i := 0; i < 8; i++ {
			body := `{"email":"victim2@example.com","password":"wrong"} ` + itoa(i)
			if post(r, "/api/login", body, "198.51.100.78:1") == http.StatusTooManyRequests {
				refused++
			}
		}
		if refused == 0 {
			t.Fatal("text after the JSON value (ignored by the handler) must not hide the account")
		}
	})
}
