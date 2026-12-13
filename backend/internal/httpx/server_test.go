package httpx

import (
	"bufio"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

var shortTimeouts = ServerTimeouts{
	ReadHeader: 300 * time.Millisecond,
	Read:       300 * time.Millisecond,
	Write:      300 * time.Millisecond,
	Idle:       300 * time.Millisecond,
}

// serve starts a server built by NewServer with the given timeouts.
func serve(t *testing.T, timeouts ServerTimeouts, handler http.Handler) *httptest.Server {
	t.Helper()
	srv := httptest.NewUnstartedServer(handler)
	srv.Config = NewServer("", handler, timeouts)
	srv.Start()
	t.Cleanup(srv.Close)
	return srv
}

func TestTheServerHasEveryTimeout(t *testing.T) {
	s := NewServer(":0", http.NotFoundHandler(), DefaultServerTimeouts)
	if s.ReadHeaderTimeout <= 0 || s.ReadTimeout <= 0 || s.WriteTimeout <= 0 || s.IdleTimeout <= 0 {
		t.Fatalf("timeouts %v %v %v %v: every one must be set", s.ReadHeaderTimeout, s.ReadTimeout, s.WriteTimeout, s.IdleTimeout)
	}
	// An image of up to 6 MiB from a phone must fit: at 100 kB/s that is about a minute.
	if s.ReadTimeout < time.Minute {
		t.Fatalf("read timeout %v is too short for the largest upload", s.ReadTimeout)
	}
}

func TestABodyTrickledSlowerThanTheReadTimeoutIsCut(t *testing.T) {
	srv := serve(t, shortTimeouts, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.ReadAll(r.Body); err != nil {
			return // the read is cut: nothing to answer
		}
		w.WriteHeader(http.StatusOK)
	}))
	conn, err := net.Dial("tcp", srv.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if _, err := io.WriteString(conn, "POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 1000\r\n\r\n"); err != nil {
		t.Fatal(err)
	}
	// One byte every 100 ms: the 1000 bytes would take 100 s.
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		if _, err := conn.Write([]byte("x")); err != nil {
			return // the server closed the connection
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatal("the connection was still open 5 s into a body trickled one byte at a time")
}

func TestAnIdleConnectionIsClosed(t *testing.T) {
	// The read timeout stands in for the idle one when that is unset: keep it out of reach.
	timeouts := shortTimeouts
	timeouts.ReadHeader, timeouts.Read = 30*time.Second, 30*time.Second
	srv := serve(t, timeouts, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) }))
	conn, err := net.Dial("tcp", srv.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if _, err := io.WriteString(conn, "GET / HTTP/1.1\r\nHost: x\r\n\r\n"); err != nil {
		t.Fatal(err)
	}
	reader := bufio.NewReader(conn)
	if resp, err := http.ReadResponse(reader, nil); err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("first request: %v %v", resp, err)
	}
	_ = conn.SetReadDeadline(time.Now().Add(3 * time.Second))
	if _, err := reader.ReadByte(); err != io.EOF {
		t.Fatalf("a kept-alive connection with no next request: %v, want it closed by the server", err)
	}
}

// The signalling WebSocket lives for the whole live: the server's read and write timeouts must not cut it.
func TestAWebSocketOutlivesTheReadAndWriteTimeouts(t *testing.T) {
	upgrader := websocket.Upgrader{}
	srv := serve(t, shortTimeouts, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		for {
			kind, msg, err := conn.ReadMessage()
			if err != nil {
				return
			}
			if err := conn.WriteMessage(kind, msg); err != nil {
				return
			}
		}
	}))
	ws, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer ws.Close()
	// Three times past every timeout, with silences longer than each of them.
	for i := 0; i < 3; i++ {
		time.Sleep(400 * time.Millisecond)
		if err := ws.WriteMessage(websocket.TextMessage, []byte("ping")); err != nil {
			t.Fatalf("write %d: %v", i+1, err)
		}
		_ = ws.SetReadDeadline(time.Now().Add(2 * time.Second))
		if _, msg, err := ws.ReadMessage(); err != nil || string(msg) != "ping" {
			t.Fatalf("echo %d: %q %v, want the WebSocket still open", i+1, msg, err)
		}
	}
}
