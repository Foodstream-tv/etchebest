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
