package auth

import (
	"net/url"
	"os"
	"strings"
)

// allowedRedirectOrigins lists the origins a Google sign-in may send the user
// back to. ALLOWED_REDIRECT_ORIGINS is a comma-separated list; when empty, the
// web app URL (APP_URL, default http://localhost:3000) is the only origin.
func allowedRedirectOrigins() []string {
	raw := strings.TrimSpace(os.Getenv("ALLOWED_REDIRECT_ORIGINS"))
	if raw == "" {
		raw = os.Getenv("APP_URL")
	}
	if strings.TrimSpace(raw) == "" {
		raw = "http://localhost:3000"
	}
	var origins []string
	for _, part := range strings.Split(raw, ",") {
		if o := originOf(strings.TrimSpace(part)); o != "" {
			origins = append(origins, o)
		}
	}
	return origins
}

// originOf returns "scheme://host[:port]" of an absolute http(s) URL, or "".
func originOf(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.User != nil {
		return ""
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return ""
	}
	return strings.ToLower(u.Scheme + "://" + u.Host)
}

// safeRedirect returns the URL to send the user back to after sign-in, or ""
// when it is not an absolute http(s) URL on an allowed origin.
func safeRedirect(raw string) string {
	origin := originOf(raw)
	if origin == "" || strings.ContainsAny(raw, "\\\r\n") {
		return ""
	}
	for _, allowed := range allowedRedirectOrigins() {
		if origin == allowed {
			return raw
		}
	}
	return ""
}

// AllowedOrigins are the origins of our own web apps (see ALLOWED_REDIRECT_ORIGINS): they may be
// redirected to after a sign-in and call the API with their session cookie.
func AllowedOrigins() []string {
	return allowedRedirectOrigins()
}

// withParams returns target with params set in its query (replacing any of the same name), its path and fragment
// kept. target is one safeRedirect accepted, so it parses and its origin is left as it is. The page's own query is
// kept byte for byte, only the pairs named in params are dropped: rebuilding it with url.Values would lose what Go
// does not parse (a ';' separator, a bad escape) and reorder the rest.
func withParams(target string, params url.Values) string {
	u, err := url.Parse(target)
	if err != nil {
		return target
	}
	var pairs []string
	if u.RawQuery != "" {
		for _, pair := range strings.Split(u.RawQuery, "&") {
			key, _, _ := strings.Cut(pair, "=")
			if unescaped, err := url.QueryUnescape(key); err == nil {
				key = unescaped
			}
			if _, replaced := params[key]; !replaced {
				pairs = append(pairs, pair)
			}
		}
	}
	if added := params.Encode(); added != "" {
		pairs = append(pairs, added)
	}
	u.RawQuery = strings.Join(pairs, "&")
	return u.String()
}
