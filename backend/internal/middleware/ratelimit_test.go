package middleware

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

// clock is a settable time for the limiter.
type clock struct{ t time.Time }

func (c *clock) now() time.Time          { return c.t }
func (c *clock) advance(d time.Duration) { c.t = c.t.Add(d) }

func newTestLimiter(limit int, window time.Duration) (*Limiter, *clock) {
	c := &clock{t: time.Date(2026, 12, 5, 10, 0, 0, 0, time.UTC)}
	l := NewLimiter(limit, window)
	l.now = c.now
	return l, c
}

func TestLimiterAllowsTheLimitThenRefusesUntilTheOldestAgesOut(t *testing.T) {
	l, c := newTestLimiter(3, time.Minute)
	for i := 1; i <= 3; i++ {
		if ok, _ := l.Allow("k"); !ok {
			t.Fatalf("attempt %d must be allowed", i)
		}
	}
	ok, retry := l.Allow("k")
	if ok || retry != time.Minute {
		t.Fatalf("4th attempt: ok=%v retry=%v, want refused for a minute", ok, retry)
	}
	c.advance(30 * time.Second)
	if ok, retry := l.Allow("k"); ok || retry != 30*time.Second {
		t.Fatalf("after 30s: ok=%v retry=%v, want refused for 30s more", ok, retry)
	}
	c.advance(31 * time.Second)
	if ok, _ := l.Allow("k"); !ok {
		t.Fatal("after the window the first attempt has aged out: one attempt is allowed")
	}
}

func TestInsistingDoesNotExtendTheWait(t *testing.T) {
	l, c := newTestLimiter(2, time.Minute)
	l.Allow("k")
	l.Allow("k")
	for i := 0; i < 50; i++ { // hammering while refused
		c.advance(time.Second)
		l.Allow("k")
	}
	c.advance(11 * time.Second) // 61s after the first two attempts
	if ok, _ := l.Allow("k"); !ok {
		t.Fatal("refused attempts must not be remembered: the slots of the first two have aged out")
	}
}

func TestTheWindowSlides(t *testing.T) {
	l, c := newTestLimiter(3, time.Minute)
	l.Allow("k") // t0
	c.advance(30 * time.Second)
	l.Allow("k") // t0+30
	c.advance(10 * time.Second)
	l.Allow("k")                // t0+40
	c.advance(21 * time.Second) // t0+61: only the first has left the window
	if ok, _ := l.Allow("k"); !ok {
		t.Fatal("one slot freed at t0+61s")
	}
	if ok, _ := l.Allow("k"); ok {
		t.Fatal("the two other attempts are still in the window: no second slot")
	}
}

func TestKeysDoNotShareACounter(t *testing.T) {
	l, _ := newTestLimiter(1, time.Minute)
	if ok, _ := l.Allow("a"); !ok {
		t.Fatal("a first")
	}
	if ok, _ := l.Allow("b"); !ok {
		t.Fatal("b has its own counter")
	}
	if ok, _ := l.Allow("a"); ok {
		t.Fatal("a is over its limit")
	}
}

func TestExpiredKeysAreForgotten(t *testing.T) {
	l, c := newTestLimiter(2, time.Minute)
	for i := 0; i < 100; i++ {
		l.Allow("user-" + strconv.Itoa(i))
	}
	c.advance(2 * time.Minute)
	l.Allow("fresh")
	l.mu.Lock()
	n := len(l.hits)
	l.mu.Unlock()
	if n != 1 {
		t.Fatalf("%d keys kept after the window, want only the fresh one", n)
	}
}

func TestAFloodOfNewKeysDoesNotRefuseEverybody(t *testing.T) {
	l, _ := newTestLimiter(1, time.Minute)
	l.maxKeys = 2
	l.Allow("a")
	l.Allow("b")
	if ok, _ := l.Allow("c"); !ok {
		t.Fatal("past the key cap a new key is served, not refused")
	}
	l.mu.Lock()
	n := len(l.hits)
	l.mu.Unlock()
	if n != 2 {
		t.Fatalf("%d keys tracked, the cap is 2", n)
	}
	if ok, _ := l.Allow("a"); ok {
		t.Fatal("a tracked key is still limited")
	}
}

func TestLimiterIsSafeUnderConcurrency(t *testing.T) {
	l := NewLimiter(50, time.Minute)
	var allowed atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 400; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if ok, _ := l.Allow("same"); ok {
				allowed.Add(1)
			}
		}()
	}
	wg.Wait()
	if allowed.Load() != 50 {
		t.Fatalf("%d attempts allowed at once, want exactly 50", allowed.Load())
	}
}

// ---- the middleware

func limitedEngine(rules ...RateRule) (*gin.Engine, *atomic.Int32) {
	gin.SetMode(gin.TestMode)
	var reached atomic.Int32
	r := gin.New()
	_ = r.SetTrustedProxies(nil)
	r.POST("/x", RateLimit(rules...), func(c *gin.Context) {
		reached.Add(1)
		b, _ := io.ReadAll(c.Request.Body)
		c.String(http.StatusOK, string(b))
	})
	return r, &reached
}

func call(r *gin.Engine, body, remote, xff string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/x", strings.NewReader(body))
	req.RemoteAddr = remote
	if xff != "" {
		req.Header.Set("X-Forwarded-For", xff)
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestARefusalIs429WithRetryAfterAndNeverReachesTheHandler(t *testing.T) {
	r, reached := limitedEngine(RateRule{Name: "ip", Limit: 2, Window: time.Minute, Key: ByIP})
	call(r, "", "192.0.2.1:1000", "")
	call(r, "", "192.0.2.1:1000", "")
	w := call(r, "", "192.0.2.1:1000", "")
	if w.Code != http.StatusTooManyRequests {
		t.Fatalf("status %d, want 429", w.Code)
	}
	retry, err := strconv.Atoi(w.Header().Get("Retry-After"))
	if err != nil || retry < 1 || retry > 60 {
		t.Fatalf("Retry-After = %q", w.Header().Get("Retry-After"))
	}
	var body struct {
		Error         string `json:"error"`
		Code          string `json:"code"`
		RetryAfterSec int    `json:"retryAfterSec"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil || body.Code != "RATE_LIMITED" || body.RetryAfterSec != retry || body.Error == "" {
		t.Fatalf("body %s (%v)", w.Body.String(), err)
	}
	if reached.Load() != 2 {
		t.Fatalf("the handler ran %d times, want 2 (the refused one never reaches it)", reached.Load())
	}
}

func TestEachRuleCountsOnItsOwnAndAnyOfThemRefuses(t *testing.T) {
	r, _ := limitedEngine(
		RateRule{Name: "account", Limit: 2, Window: time.Minute, Key: ByJSONField("email")},
		RateRule{Name: "ip", Limit: 100, Window: time.Minute, Key: ByIP},
	)
	// Two addresses, one account: the account rule sees both.
	call(r, `{"email":"a@x.io"}`, "192.0.2.1:1", "")
	call(r, `{"email":"a@x.io"}`, "192.0.2.2:1", "")
	if w := call(r, `{"email":"a@x.io"}`, "192.0.2.3:1", ""); w.Code != http.StatusTooManyRequests {
		t.Fatalf("a third address on the same account: %d, want 429", w.Code)
	}
	if w := call(r, `{"email":"b@x.io"}`, "192.0.2.1:1", ""); w.Code != http.StatusOK {
		t.Fatalf("another account: %d, want 200", w.Code)
	}
}

func TestARuleWithoutItsKeyDoesNotApply(t *testing.T) {
	r, _ := limitedEngine(RateRule{Name: "account", Limit: 1, Window: time.Minute, Key: ByJSONField("email")})
	for _, body := range []string{``, `not json`, `[1,2]`, `{"other":"x"}`, `{"email":42}`, `{"email":"   "}`} {
		for i := 0; i < 3; i++ {
			if w := call(r, body, "192.0.2.1:1", ""); w.Code != http.StatusOK {
				t.Fatalf("body %q: %d, want 200 (no key, no limit)", body, w.Code)
			}
		}
	}
}

func TestTheAccountIsMatchedWhateverTheCaseAndSpaces(t *testing.T) {
	r, _ := limitedEngine(RateRule{Name: "account", Limit: 2, Window: time.Minute, Key: ByJSONField("email")})
	call(r, `{"email":"Jane@X.io"}`, "192.0.2.1:1", "")
	call(r, `{"email":" jane@x.io "}`, "192.0.2.1:1", "")
	if w := call(r, `{"email":"JANE@X.IO"}`, "192.0.2.1:1", ""); w.Code != http.StatusTooManyRequests {
		t.Fatalf("the same account written differently: %d, want 429", w.Code)
	}
}

func TestTheHandlerStillReadsTheBody(t *testing.T) {
	r, _ := limitedEngine(
		RateRule{Name: "a", Limit: 5, Window: time.Minute, Key: ByJSONField("email")},
		RateRule{Name: "b", Limit: 5, Window: time.Minute, Key: ByIPAndJSONField("email")},
	)
	const body = `{"email":"a@x.io","password":"secret"}`
	if w := call(r, body, "192.0.2.1:1", ""); w.Body.String() != body {
		t.Fatalf("the handler read %q, want the whole body back", w.Body.String())
	}
}

type brokenBody struct{}

func (brokenBody) Read([]byte) (int, error) { return 0, errors.New("boom") }

func TestAReadFailureIsSeenByTheHandlerToo(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var handlerErr error
	r := gin.New()
	r.POST("/x", RateLimit(RateRule{Name: "a", Limit: 5, Window: time.Minute, Key: ByJSONField("email")}), func(c *gin.Context) {
		_, handlerErr = io.ReadAll(c.Request.Body)
		c.Status(http.StatusOK)
	})
	req := httptest.NewRequest(http.MethodPost, "/x", brokenBody{})
	r.ServeHTTP(httptest.NewRecorder(), req)
	if handlerErr == nil || handlerErr.Error() != "boom" {
		t.Fatalf("handler error = %v, want the same read error", handlerErr)
	}
}

func TestAccountAndAddressTogetherDoNotLetAStrangerLockTheOwnerOut(t *testing.T) {
	r, _ := limitedEngine(RateRule{Name: "pair", Limit: 2, Window: time.Minute, Key: ByIPAndJSONField("email")})
	call(r, `{"email":"owner@x.io"}`, "198.51.100.66:1", "") // the stranger
	call(r, `{"email":"owner@x.io"}`, "198.51.100.66:1", "")
	if w := call(r, `{"email":"owner@x.io"}`, "198.51.100.66:1", ""); w.Code != http.StatusTooManyRequests {
		t.Fatalf("the stranger is limited: %d", w.Code)
	}
	if w := call(r, `{"email":"owner@x.io"}`, "192.0.2.10:1", ""); w.Code != http.StatusOK {
		t.Fatalf("the owner from their own address: %d, want 200", w.Code)
	}
	if w := call(r, `{"email":"other@x.io"}`, "198.51.100.66:1", ""); w.Code != http.StatusOK {
		t.Fatalf("the same source on another account has its own count: %d, want 200", w.Code)
	}
}

// ---- the address a limit counts

func clientIPEngine(trusted []string) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	_ = r.SetTrustedProxies(trusted)
	r.GET("/ip", func(c *gin.Context) { c.String(http.StatusOK, ByIP(c)) })
	return r
}

func ipOf(r *gin.Engine, remote, xff string) string {
	req := httptest.NewRequest(http.MethodGet, "/ip", nil)
	req.RemoteAddr = remote
	if xff != "" {
		req.Header.Set("X-Forwarded-For", xff)
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w.Body.String()
}

func TestAHeaderCannotChangeTheAddressUnlessItComesFromATrustedProxy(t *testing.T) {
	// No proxy trusted (the server faces its clients): the header is ignored.
	if got := ipOf(clientIPEngine(nil), "203.0.113.9:5000", "198.51.100.7"); got != "203.0.113.9" {
		t.Fatalf("no trusted proxy: ip = %s, want the connection's", got)
	}
	// Behind nginx (trusted): the client the proxy reports.
	if got := ipOf(clientIPEngine([]string{"10.0.0.0/8"}), "10.0.0.5:5000", "198.51.100.7"); got != "198.51.100.7" {
		t.Fatalf("trusted proxy: ip = %s, want the reported client", got)
	}
	// A trusted network does not make an outsider trusted: its header is a lie.
	if got := ipOf(clientIPEngine([]string{"10.0.0.0/8"}), "203.0.113.9:5000", "198.51.100.7"); got != "203.0.113.9" {
		t.Fatalf("outsider with a header: ip = %s, want the connection's", got)
	}
}

func TestRotatingTheForwardedHeaderDoesNotEscapeTheLimit(t *testing.T) {
	r, _ := limitedEngine(RateRule{Name: "ip", Limit: 3, Window: time.Minute, Key: ByIP})
	var last int
	for i := 0; i < 5; i++ {
		last = call(r, "", "203.0.113.9:5000", "198.51.100."+strconv.Itoa(i+1)).Code
	}
	if last != http.StatusTooManyRequests {
		t.Fatalf("5th attempt with a different X-Forwarded-For each time: %d, want 429", last)
	}
}

// ---- a body cannot be written to be counted differently from how the handler reads it

// handlerView reads a body the way the auth handlers do (ShouldBindJSON: one JSON value decoded into a struct).
func handlerView(body string) string {
	var req struct {
		Email string `json:"email"`
	}
	_ = json.NewDecoder(strings.NewReader(body)).Decode(&req)
	return strings.ToLower(strings.TrimSpace(req.Email))
}

func TestTheAccountIsTheOneTheHandlerReads(t *testing.T) {
	// Each body names the victim to the handler, and something else (or nothing) to a naive reader of the JSON.
	bodies := []string{
		`{"email":"junk1@x.io","EMAIL":"victim@x.io"}`,    // names match whatever their case, the last one wins
		`{"email":"junk2@x.io","Email":"victim@x.io"}`,    //
		`{"email":"victim@x.io"} trailing garbage`,        // the handler stops after the first value
		`{"email":"victim@x.io"}{"email":"junk3@x.io"}`,   // a second value is ignored
		`{"email":"victim@x.io","email":"victim@x.io  "}`, // the same name twice
	}
	key := ByJSONField("email")
	for _, body := range bodies {
		if handlerView(body) != "victim@x.io" {
			t.Fatalf("test body %q is not read as the victim by the handler", body)
		}
		gin.SetMode(gin.TestMode)
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(http.MethodPost, "/x", strings.NewReader(body))
		if got := key(c); got != "email:victim@x.io" {
			t.Errorf("body %q is counted as %q, want the victim the handler reads", body, got)
		}
	}
}

func TestAnAccountNamedTwiceIsCountedByTheFirstFieldGiven(t *testing.T) {
	// A handler that looks up userId first: the attacker's fresh junk e-mail must not give a fresh counter.
	r, _ := limitedEngine(RateRule{Name: "account", Limit: 2, Window: time.Minute, Key: ByJSONField("userId", "email")})
	var last int
	for i := 0; i < 4; i++ {
		last = call(r, `{"userId":"victim-id","email":"junk`+strconv.Itoa(i)+`@x.io"}`, "192.0.2.1:1", "").Code
	}
	if last != http.StatusTooManyRequests {
		t.Fatalf("4th attempt on one userId with a new e-mail each time: %d, want 429", last)
	}
	// Without a userId the e-mail is the account.
	if code := call(r, `{"email":"someone@x.io"}`, "192.0.2.1:1", "").Code; code != http.StatusOK {
		t.Fatalf("another account by e-mail: %d, want 200", code)
	}
}

func TestAHugeValueDoesNotFillTheMemoryOfTheLimiter(t *testing.T) {
	big := strings.Repeat("a", 1<<20)
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest(http.MethodPost, "/x", strings.NewReader(`{"email":"`+big+`"}`))
	key := ByJSONField("email")(c)
	if len(key) > 100 {
		t.Fatalf("a 1 MiB value gives a key of %d bytes, want it bounded", len(key))
	}
	// Still a stable account: the same value is the same key, another is another.
	c2, _ := gin.CreateTestContext(httptest.NewRecorder())
	c2.Request = httptest.NewRequest(http.MethodPost, "/x", strings.NewReader(`{"email":"`+big+`"}`))
	c3, _ := gin.CreateTestContext(httptest.NewRecorder())
	c3.Request = httptest.NewRequest(http.MethodPost, "/x", strings.NewReader(`{"email":"`+big+`b"}`))
	if ByJSONField("email")(c2) != key || ByJSONField("email")(c3) == key {
		t.Fatal("the key of a long value must still tell one value from another")
	}
	// An ordinary address is kept as it is.
	c4, _ := gin.CreateTestContext(httptest.NewRecorder())
	c4.Request = httptest.NewRequest(http.MethodPost, "/x", strings.NewReader(`{"email":"Jane@x.io"}`))
	if got := ByJSONField("email")(c4); got != "email:jane@x.io" {
		t.Fatalf("key = %q", got)
	}
}

// ---- IPv6 clients

func TestAnIPv6ClientIsCountedAsItsNetwork(t *testing.T) {
	cases := map[string]string{
		"203.0.113.9":                "203.0.113.9",
		"2001:db8:1:2:aaaa::1":       "2001:db8:1:2::/64",
		"2001:db8:1:2:bbbb:cccc::ff": "2001:db8:1:2::/64", // same /64: same source
		"2001:db8:1:3::1":            "2001:db8:1:3::/64", // another /64: another source
		"::ffff:203.0.113.9":         "203.0.113.9",       // an IPv4 client seen through an IPv6 socket
		"fe80::1%eth0":               "fe80::/64",
		"not an address":             "not an address",
	}
	for in, want := range cases {
		if got := sourceOf(in); got != want {
			t.Errorf("sourceOf(%q) = %q, want %q", in, got, want)
		}
	}
	r, _ := limitedEngine(RateRule{Name: "ip", Limit: 3, Window: time.Minute, Key: ByIP})
	var last int
	for i := 0; i < 5; i++ {
		last = call(r, "", "[2001:db8:1:2:"+strconv.Itoa(i+1)+"::1]:5000", "").Code
	}
	if last != http.StatusTooManyRequests {
		t.Fatalf("5th attempt from five addresses of one /64: %d, want 429", last)
	}
}

// ---- the order of the rules

func TestARefusedSourceDoesNotUseUpTheAccountAllowance(t *testing.T) {
	r, _ := limitedEngine(
		RateRule{Name: "source", Limit: 2, Window: time.Minute, Key: ByIP},
		RateRule{Name: "account", Limit: 3, Window: time.Minute, Key: ByJSONField("email")},
	)
	const body = `{"email":"victim@x.io"}`
	for i := 0; i < 10; i++ { // an attacker insisting from one address
		call(r, body, "198.51.100.1:1", "")
	}
	// It took 2 of the 3 the account has; its refused attempts took nothing more. The owner can still try.
	if code := call(r, body, "192.0.2.50:1", "").Code; code != http.StatusOK {
		t.Fatalf("the owner's attempt: %d, want 200 (the attacker's refused attempts must not count on the account)", code)
	}
}

func TestARequestWithoutAnAddressIsStillLimited(t *testing.T) {
	r, _ := limitedEngine(RateRule{Name: "ip", Limit: 2, Window: time.Minute, Key: ByIP})
	var last int
	for i := 0; i < 4; i++ {
		last = call(r, "", "", "").Code // a RemoteAddr that is not an address: ClientIP() is empty
	}
	if last != http.StatusTooManyRequests {
		t.Fatalf("4th request without an address: %d, want 429", last)
	}
}

// ---- answering a refusal in another way

func refusalEngine(refuse Refusal) (*gin.Engine, *atomic.Int32) {
	gin.SetMode(gin.TestMode)
	var reached atomic.Int32
	r := gin.New()
	_ = r.SetTrustedProxies(nil)
	limiter := NewRateLimiter(RateRule{Name: "ip", Limit: 2, Window: time.Minute, Key: ByIP})
	handler := func(c *gin.Context) {
		reached.Add(1)
		c.String(http.StatusOK, "reached")
	}
	r.POST("/x", limiter.Handler(), handler)
	r.GET("/x", limiter.HandlerWithRefusal(refuse), handler)
	return r, &reached
}

func get(r *gin.Engine, remote string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, "/x", nil)
	req.RemoteAddr = remote
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestARefusalCanBeAnsweredOtherwiseAndStillNeverReachesTheHandler(t *testing.T) {
	var given int
	r, reached := refusalEngine(func(c *gin.Context, retryAfterSec int) bool {
		given = retryAfterSec
		c.Redirect(http.StatusTemporaryRedirect, "https://app.example/back")
		return true // without aborting: the middleware must
	})
	// The two handlers share their counters: one attempt by each uses the allowance.
	if w := call(r, "", "192.0.2.1:1000", ""); w.Code != http.StatusOK {
		t.Fatalf("first attempt: %d", w.Code)
	}
	if w := get(r, "192.0.2.1:1000"); w.Code != http.StatusOK {
		t.Fatalf("second attempt: %d", w.Code)
	}

	w := get(r, "192.0.2.1:1000")
	if w.Code != http.StatusTemporaryRedirect || w.Header().Get("Location") != "https://app.example/back" {
		t.Fatalf("refused GET: %d to %q, want the refusal's redirect", w.Code, w.Header().Get("Location"))
	}
	if strings.Contains(w.Body.String(), "RATE_LIMITED") || strings.Contains(w.Body.String(), "reached") {
		t.Fatalf("refused GET body %q: neither the JSON 429 nor the handler", w.Body.String())
	}
	if given < 1 || given > 60 || w.Header().Get("Retry-After") != strconv.Itoa(given) {
		t.Fatalf("refusal given %ds, Retry-After %q", given, w.Header().Get("Retry-After"))
	}
	// The other handler of the same limiter keeps the JSON 429.
	if w := call(r, "", "192.0.2.1:1000", ""); w.Code != http.StatusTooManyRequests || !strings.Contains(w.Body.String(), "RATE_LIMITED") {
		t.Fatalf("refused POST: %d %s, want the JSON 429", w.Code, w.Body.String())
	}
	if reached.Load() != 2 {
		t.Fatalf("the handler ran %d times, want 2", reached.Load())
	}
}

func TestARefusalWithoutABetterAnswerFallsBackTo429(t *testing.T) {
	r, reached := refusalEngine(func(*gin.Context, int) bool { return false })
	get(r, "192.0.2.1:1000")
	get(r, "192.0.2.1:1000")
	w := get(r, "192.0.2.1:1000")
	if w.Code != http.StatusTooManyRequests || !strings.Contains(w.Body.String(), "RATE_LIMITED") || w.Header().Get("Retry-After") == "" {
		t.Fatalf("refused GET: %d %s, want the JSON 429", w.Code, w.Body.String())
	}
	if reached.Load() != 2 {
		t.Fatalf("the handler ran %d times, want 2", reached.Load())
	}
}

func TestByUserCountsTheSignedInAccountWhateverItsAddress(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	_ = r.SetTrustedProxies(nil)
	r.POST("/x", func(c *gin.Context) {
		if u := c.GetHeader("X-Test-User"); u != "" {
			c.Set("userId", u) // what the authentication middleware does
		}
		c.Next()
	}, RateLimit(RateRule{Name: "user", Limit: 2, Window: time.Minute, Key: ByUser}), func(c *gin.Context) { c.Status(http.StatusOK) })
	send := func(user, remote string) int {
		req := httptest.NewRequest(http.MethodPost, "/x", nil)
		req.RemoteAddr = remote
		if user != "" {
			req.Header.Set("X-Test-User", user)
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w.Code
	}
	send("alice", "192.0.2.1:1")
	send("alice", "198.51.100.2:1")
	if code := send("alice", "203.0.113.3:1"); code != http.StatusTooManyRequests {
		t.Fatalf("third call of one account from a third address: %d, want 429", code)
	}
	if code := send("bob", "192.0.2.1:1"); code != http.StatusOK {
		t.Fatalf("another account behind the same address: %d, want 200", code)
	}
	for i := 0; i < 5; i++ {
		if code := send("", "192.0.2.1:1"); code != http.StatusOK {
			t.Fatalf("no account: %d, want the rule not to apply", code)
		}
	}
}
