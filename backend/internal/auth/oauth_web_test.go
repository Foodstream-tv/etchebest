package auth

import (
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// roundTrip answers every outgoing request of the test (no request leaves the machine).
type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

// The callback's failures send the browser back to the page it came from with the error added to that page's query.
func TestGoogleCallbackFailuresKeepTheQueryOfThePage(t *testing.T) {
	t.Setenv("ALLOWED_REDIRECT_ORIGINS", "https://app.example")
	gin.SetMode(gin.TestMode)

	for _, tc := range []struct {
		name, wantError string
		answer          roundTrip
	}{
		{"the token exchange fails", "failed_to_exchange_token", func(*http.Request) (*http.Response, error) {
			return nil, errors.New("unreachable")
		}},
		{"the token answer is not JSON", "invalid_token_response", func(r *http.Request) (*http.Response, error) {
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader("not json")), Request: r}, nil
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			prev := http.DefaultClient.Transport
			http.DefaultClient.Transport = tc.answer
			t.Cleanup(func() { http.DefaultClient.Transport = prev })

			r := gin.New()
			r.GET("/callback", GoogleCallback(nil, []byte("k"), "id", "secret", "https://api.example/callback"))
			req := httptest.NewRequest(http.MethodGet, "/callback?code=c&state=s", nil)
			req.AddCookie(&http.Cookie{Name: "oauth_state", Value: "s"})
			req.AddCookie(&http.Cookie{Name: "oauth_redirect", Value: "https://app.example/auth/callback?from=signup"})
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)

			if w.Code != http.StatusTemporaryRedirect {
				t.Fatalf("status %d, want a redirect", w.Code)
			}
			loc, err := url.Parse(w.Header().Get("Location"))
			if err != nil || loc.Host != "app.example" || loc.Path != "/auth/callback" {
				t.Fatalf("redirected to %q (%v)", w.Header().Get("Location"), err)
			}
			if q := loc.Query(); q.Get("error") != tc.wantError || q.Get("from") != "signup" {
				t.Fatalf("query %q: want error=%s next to from=signup", loc.RawQuery, tc.wantError)
			}
		})
	}
}

// expiredCookies are the cookies the response deletes.
func expiredCookies(w *httptest.ResponseRecorder) map[string]bool {
	out := map[string]bool{}
	for _, c := range (&http.Response{Header: w.Header()}).Cookies() {
		if c.MaxAge < 0 {
			out[c.Name] = true
		}
	}
	return out
}

// The two checks made before talking to Google (no code: the user cancelled on Google's page; a state that does
// not match) also send the browser back to the app, and every failure ends the sign-in in progress.
func TestGoogleCallbackRefusalsBeforeGoogleGoBackToTheAppAndEndTheSignIn(t *testing.T) {
	t.Setenv("ALLOWED_REDIRECT_ORIGINS", "https://app.example")
	gin.SetMode(gin.TestMode)
	// Nothing may leave the machine: none of these cases talks to Google.
	prev := http.DefaultClient.Transport
	http.DefaultClient.Transport = roundTrip(func(r *http.Request) (*http.Response, error) {
		t.Errorf("unexpected request to %s", r.URL)
		return nil, errors.New("no network in tests")
	})
	t.Cleanup(func() { http.DefaultClient.Transport = prev })

	for _, tc := range []struct{ name, query, state, wantError string }{
		{"the user cancels on Google's page", "?error=access_denied&state=s", "s", "access_denied"},
		{"no code at all", "?state=s", "s", "missing_code"},
		{"a state that is not the cookie's", "?code=c&state=forged", "s", "invalid_state"},
		{"no state cookie", "?code=c&state=s", "", "invalid_state"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := gin.New()
			r.GET("/callback", GoogleCallback(nil, []byte("k"), "id", "secret", "https://api.example/callback"))
			req := httptest.NewRequest(http.MethodGet, "/callback"+tc.query, nil)
			if tc.state != "" {
				req.AddCookie(&http.Cookie{Name: "oauth_state", Value: tc.state})
			}
			req.AddCookie(&http.Cookie{Name: "oauth_redirect", Value: "https://app.example/auth/callback"})
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)

			loc, err := url.Parse(w.Header().Get("Location"))
			if w.Code != http.StatusTemporaryRedirect || err != nil || loc.Host != "app.example" || loc.Query().Get("error") != tc.wantError {
				t.Fatalf("%d to %q, want a redirect to the app with error=%s", w.Code, w.Header().Get("Location"), tc.wantError)
			}
			if gone := expiredCookies(w); !gone["oauth_state"] || !gone["oauth_redirect"] {
				t.Fatalf("deleted cookies %v, want the state and the return page", gone)
			}
		})
	}

	t.Run("without a page to go back to, the answer stays JSON", func(t *testing.T) {
		r := gin.New()
		r.GET("/callback", GoogleCallback(nil, []byte("k"), "id", "secret", "https://api.example/callback"))
		for _, cookie := range []string{"", "https://evil.test/auth/callback"} {
			req := httptest.NewRequest(http.MethodGet, "/callback?state=s", nil)
			if cookie != "" {
				req.AddCookie(&http.Cookie{Name: "oauth_redirect", Value: cookie})
			}
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != http.StatusBadRequest || w.Header().Get("Location") != "" || !strings.Contains(w.Body.String(), "authorization code not provided") {
				t.Fatalf("cookie %q: %d %q %s, want the JSON 400", cookie, w.Code, w.Header().Get("Location"), w.Body.String())
			}
		}
	})
}

// A refusal of the rate limit also ends the sign-in in progress.
func TestARateLimitedCallbackEndsTheSignIn(t *testing.T) {
	t.Setenv("ALLOWED_REDIRECT_ORIGINS", "https://app.example")
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodGet, "/callback", nil)
	c.Request.AddCookie(&http.Cookie{Name: "oauth_redirect", Value: "https://app.example/auth/callback"})
	if !GoogleCallbackRateLimited(c, 42) {
		t.Fatal("a valid page must be redirected to")
	}
	if gone := expiredCookies(w); !gone["oauth_state"] || !gone["oauth_redirect"] {
		t.Fatalf("deleted cookies %v, want the state and the return page", gone)
	}
}

// Without prompt=select_account, Google reuses the browser's session and earlier consent and comes straight back:
// after deleting their account, a user clicking "Sign up with Google" was signed into a new account without a screen.
func TestGoogleSignInAlwaysAsksWhichAccountToUse(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/start", GoogleStartAuth("client-id", "https://example.test/api/auth/google/callback"))

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/start", nil))

	if w.Code != http.StatusTemporaryRedirect {
		t.Fatalf("status = %d, want %d", w.Code, http.StatusTemporaryRedirect)
	}
	loc, err := url.Parse(w.Header().Get("Location"))
	if err != nil {
		t.Fatalf("bad Location: %v", err)
	}
	if got := loc.Query().Get("prompt"); got != "select_account" {
		t.Fatalf("prompt = %q, want select_account (Location %s)", got, loc)
	}
}
