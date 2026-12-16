package room

import (
	"net/http/httptest"
	"testing"
)

func TestTheWebSocketOnlyAcceptsOurOrigins(t *testing.T) {
	t.Setenv("CORS_ALLOWED_ORIGINS", "")
	for origin, want := range map[string]bool{
		"":                                  true, // mobile app: no Origin header
		"http://localhost:3000":             true,
		"https://foodstream.live":           true,
		"https://analytics.foodstream.live": true,
		"https://foodstream.tv":             false, // former domain
		"https://evilfoodstream.live":       false,
		"https://foodstream.live.evil.test": false,
	} {
		r := httptest.NewRequest("GET", "http://api.internal/api/webrtc/offers", nil)
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		if got := upgrader.CheckOrigin(r); got != want {
			t.Errorf("origin %q accepted: %v, want %v", origin, got, want)
		}
	}
}
