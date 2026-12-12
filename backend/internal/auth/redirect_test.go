package auth

import (
	"net/url"
	"testing"
)

func TestSafeRedirect(t *testing.T) {
	t.Setenv("ALLOWED_REDIRECT_ORIGINS", "https://foodstream.live, http://localhost:3002")

	allowed := []string{
		"https://foodstream.live/auth/callback",
		"http://localhost:3002/auth/callback",
		"HTTPS://FOODSTREAM.LIVE/auth/callback",
	}
	for _, raw := range allowed {
		if got := safeRedirect(raw); got != raw {
			t.Errorf("safeRedirect(%q) = %q, want it accepted", raw, got)
		}
	}

	refused := []string{
		"",
		"https://evil.test/",
		"https://foodstream.live.evil.test/auth/callback",
		"https://foodstream.live@evil.test/auth/callback",
		"https://evil.test/https://foodstream.live/",
		"//evil.test/",
		"/auth/callback",
		"javascript:alert(1)",
		"http://foodstream.live/auth/callback",
		"https://foodstream.live:444/auth/callback",
		"https://foodstream.live\\@evil.test/",
	}
	for _, raw := range refused {
		if got := safeRedirect(raw); got != "" {
			t.Errorf("safeRedirect(%q) = %q, want it refused", raw, got)
		}
	}
}

func TestWithParamsAddsToTheQueryOfThePage(t *testing.T) {
	params := url.Values{"error": {"rate_limited"}}
	for _, tc := range []struct{ target, want string }{
		{"https://app.example/auth/callback", "https://app.example/auth/callback?error=rate_limited"},
		{"https://app.example/auth/callback?from=signup", "https://app.example/auth/callback?from=signup&error=rate_limited"},
		// The page's own query is kept as it is, even what Go's query parser would drop or reorder.
		{"https://app.example/auth/callback?b=2;c=3&a=%zz", "https://app.example/auth/callback?b=2;c=3&a=%zz&error=rate_limited"},
		{"https://app.example/auth/callback?z=1&a=2", "https://app.example/auth/callback?z=1&a=2&error=rate_limited"},
		// A pair of the same name is replaced, however its name is escaped.
		{"https://app.example/auth/callback?err%6Fr=old&x=1", "https://app.example/auth/callback?x=1&error=rate_limited"},
		{"https://app.example/auth/callback?error=old", "https://app.example/auth/callback?error=rate_limited"},
		{"https://app.example/auth/callback#top", "https://app.example/auth/callback?error=rate_limited#top"},
		{"https://app.example", "https://app.example?error=rate_limited"},
	} {
		if got := withParams(tc.target, params); got != tc.want {
			t.Errorf("withParams(%q) = %q, want %q", tc.target, got, tc.want)
		}
	}
	if got := withParams("https://app.example/cb", url.Values{"error": {"a&b=c"}}); got != "https://app.example/cb?error=a%26b%3Dc" {
		t.Errorf("a value is escaped: got %q", got)
	}
}

func TestAllowedRedirectOriginsDefaultsToAppURL(t *testing.T) {
	t.Setenv("ALLOWED_REDIRECT_ORIGINS", "")
	t.Setenv("APP_URL", "https://app.example.com/")
	if safeRedirect("https://app.example.com/auth/callback") == "" {
		t.Error("APP_URL origin must be allowed by default")
	}
	if safeRedirect("http://localhost:3000/auth/callback") != "" {
		t.Error("localhost must not be allowed when APP_URL is set")
	}
}
