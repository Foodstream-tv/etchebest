package routes

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// The Google callback page lets 30 attempts per address in 10 minutes through (production limits).
const googleLimit = 30

// googleCallback is the browser coming back from Google, with the cookie the start of the sign-in set (if any).
// No code is given: a request that reaches the handler is answered "authorization code not provided" (in JSON
// without a valid cookie, or by a redirect with error=missing_code to the page of the cookie).
func googleCallback(r *gin.Engine, redirectCookie, remote string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, "/api/auth/google/callback?state=s", nil)
	if redirectCookie != "" {
		req.AddCookie(&http.Cookie{Name: "oauth_redirect", Value: redirectCookie})
	}
	req.RemoteAddr = remote
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

// useUpGoogleLimit sends the allowed callbacks of one address; none of them may be refused.
func useUpGoogleLimit(t *testing.T, r *gin.Engine, cookie, remote string) {
	t.Helper()
	for i := 0; i < googleLimit; i++ {
		if w := googleCallback(r, cookie, remote); refusedByTheLimit(w) || !reachedTheHandler(w) {
			t.Fatalf("callback %d refused too early: %d %s", i+1, w.Code, w.Header().Get("Location"))
		}
	}
}

func redirectError(w *httptest.ResponseRecorder) string {
	loc, err := url.Parse(w.Header().Get("Location"))
	if err != nil {
		return ""
	}
	return loc.Query().Get("error")
}

func reachedTheHandler(w *httptest.ResponseRecorder) bool {
	return strings.Contains(w.Body.String(), "authorization code not provided") || redirectError(w) == "missing_code"
}

func refusedByTheLimit(w *httptest.ResponseRecorder) bool {
	return w.Code == http.StatusTooManyRequests || redirectError(w) == "rate_limited"
}

func TestARefusedGoogleCallbackGoesBackToTheApp(t *testing.T) {
	for _, tc := range []struct{ name, cookie, wantPath, wantFrom string }{
		{"the callback page of the app", "https://app.example/auth/callback", "/auth/callback", ""},
		{"a page that already has a query", "https://app.example/auth/callback?from=signup", "/auth/callback", "signup"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := rateLimitedApp(t)
			t.Setenv("ALLOWED_REDIRECT_ORIGINS", "https://app.example")
			useUpGoogleLimit(t, r, tc.cookie, "198.51.100.66:1")

			w := googleCallback(r, tc.cookie, "198.51.100.66:1")
			if w.Code != http.StatusTemporaryRedirect {
				t.Fatalf("refused callback: %d %s, want a redirect back to the app", w.Code, w.Body.String())
			}
			if reachedTheHandler(w) {
				t.Fatal("the refused callback reached the handler")
			}
			loc, err := url.Parse(w.Header().Get("Location"))
			if err != nil || loc.Scheme != "https" || loc.Host != "app.example" || loc.Path != tc.wantPath || loc.Fragment != "" {
				t.Fatalf("redirected to %q (%v), want the page of the cookie", w.Header().Get("Location"), err)
			}
			q := loc.Query()
			if q.Get("error") != "rate_limited" || q.Get("from") != tc.wantFrom {
				t.Fatalf("query %q: want error=rate_limited and the page's own parameters kept", loc.RawQuery)
			}
			retry, err := strconv.Atoi(q.Get("retryAfterSec"))
			if err != nil || retry < 1 || retry > 600 || w.Header().Get("Retry-After") != q.Get("retryAfterSec") {
				t.Fatalf("retryAfterSec %q, Retry-After %q", q.Get("retryAfterSec"), w.Header().Get("Retry-After"))
			}
		})
	}
}

func TestARefusedGoogleCallbackNeverRedirectsOutsideTheApp(t *testing.T) {
	for _, cookie := range []string{
		"", // no cookie: the sign-in did not name a page
		"https://evil.test/auth/callback",
		"https://app.example.evil.test/auth/callback",
		"https://app.example@evil.test/auth/callback",
		"//evil.test/auth/callback",
		"/auth/callback",
		"javascript:alert(1)",
		"http://app.example/auth/callback", // another scheme is another origin
		"https://app.example\\@evil.test/",
	} {
		t.Run(cookie, func(t *testing.T) {
			r := rateLimitedApp(t)
			t.Setenv("ALLOWED_REDIRECT_ORIGINS", "https://app.example")
			useUpGoogleLimit(t, r, cookie, "198.51.100.66:1")

			w := googleCallback(r, cookie, "198.51.100.66:1")
			if loc := w.Header().Get("Location"); loc != "" {
				t.Fatalf("redirected to %q", loc)
			}
			assertJSON429(t, w)
			if reachedTheHandler(w) {
				t.Fatal("the refused callback reached the handler")
			}
		})
	}
}

func TestTheAppRoutesOfTheGoogleSignInKeepTheJSON429AndShareTheCount(t *testing.T) {
	r := rateLimitedApp(t)
	t.Setenv("ALLOWED_REDIRECT_ORIGINS", "https://app.example")
	const cookie = "https://app.example/auth/callback"
	useUpGoogleLimit(t, r, cookie, "198.51.100.66:1") // the browser page and the apps count together

	for _, path := range []string{"/api/auth/google/callback", "/api/auth/google/mobile"} {
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(`{"access_token":"x"}`))
		req.Header.Set("Content-Type", "application/json")
		req.AddCookie(&http.Cookie{Name: "oauth_redirect", Value: cookie})
		req.RemoteAddr = "198.51.100.66:1"
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if loc := w.Header().Get("Location"); loc != "" {
			t.Fatalf("POST %s redirected to %q, want the JSON 429", path, loc)
		}
		assertJSON429(t, w)
	}
}

func assertJSON429(t *testing.T, w *httptest.ResponseRecorder) {
	t.Helper()
	var body struct {
		Code          string `json:"code"`
		RetryAfterSec int    `json:"retryAfterSec"`
	}
	if w.Code != http.StatusTooManyRequests || json.Unmarshal(w.Body.Bytes(), &body) != nil || body.Code != "RATE_LIMITED" || body.RetryAfterSec < 1 {
		t.Fatalf("got %d %s, want the JSON 429", w.Code, w.Body.String())
	}
}
