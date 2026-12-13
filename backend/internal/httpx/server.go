package httpx

import (
	"net/http"
	"time"
)

// ServerTimeouts bound how long a client may hold a connection without making progress.
type ServerTimeouts struct {
	// ReadHeader is the time to send the request line and headers (a slowloris client never finishes them).
	ReadHeader time.Duration
	// Read is the time to send the whole request, body included: long enough for the largest body accepted (an image
	// of up to 6 MiB from a phone on a slow network), short enough that a client trickling it cannot hold the
	// connection for ever.
	Read time.Duration
	// Write is the time to send the whole response. The longest are HLS segments and images, a few MiB.
	Write time.Duration
	// Idle is how long a kept-alive connection waits for its next request.
	Idle time.Duration
}

// DefaultServerTimeouts are the server's. A WebSocket is not concerned: net/http clears the connection's deadlines
// when it is handed over (hijacked), and the signalling WebSocket sets its own (pings, see modules/room).
var DefaultServerTimeouts = ServerTimeouts{
	ReadHeader: 10 * time.Second,
	Read:       2 * time.Minute,
	Write:      2 * time.Minute,
	Idle:       2 * time.Minute,
}

// NewServer is the HTTP server of the API with the given timeouts.
func NewServer(addr string, handler http.Handler, timeouts ServerTimeouts) *http.Server {
	return &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: timeouts.ReadHeader,
		ReadTimeout:       timeouts.Read,
		WriteTimeout:      timeouts.Write,
		IdleTimeout:       timeouts.Idle,
	}
}
