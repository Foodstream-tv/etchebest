package middleware

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"net/netip"
	"reflect"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// Limiter allows a key (an address, an account...) a number of attempts in a sliding window: every attempt is
// remembered for the length of the window, and one more than the limit is refused until the oldest has aged out.
// It lives in memory, which is right for this server (one process, as the rooms are in memory too).
type Limiter struct {
	mu        sync.Mutex
	limit     int
	window    time.Duration
	hits      map[string][]time.Time
	maxKeys   int
	lastSweep time.Time
	now       func() time.Time // replaced in tests
}

// defaultMaxKeys bounds the memory a flood of distinct keys can take: a key holds at most `limit` times.
const defaultMaxKeys = 50_000

func NewLimiter(limit int, window time.Duration) *Limiter {
	return &Limiter{limit: limit, window: window, hits: map[string][]time.Time{}, maxKeys: defaultMaxKeys, now: time.Now}
}

// Allow records an attempt of key and tells whether it is within the limit. When it is not, retry is how long
// until a slot frees; a refused attempt is not recorded, so insisting does not extend the wait.
func (l *Limiter) Allow(key string) (ok bool, retry time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	l.sweep(now)

	times := l.prune(l.hits[key], now)
	if len(times) >= l.limit {
		l.hits[key] = times
		return false, times[0].Add(l.window).Sub(now)
	}
	if _, known := l.hits[key]; !known && len(l.hits) >= l.maxKeys {
		// Full of live keys (an attack from very many sources): keep serving rather than refuse everybody, which
		// would turn the limiter into the way to take the service down.
		return true, 0
	}
	l.hits[key] = append(times, now)
	return true, 0
}

// prune drops the times that left the window (they are in order, oldest first).
func (l *Limiter) prune(times []time.Time, now time.Time) []time.Time {
	cut := now.Add(-l.window)
	i := 0
	for i < len(times) && !times[i].After(cut) {
		i++
	}
	return times[i:]
}

// sweep forgets the keys whose attempts all left the window, at most once per window.
func (l *Limiter) sweep(now time.Time) {
	if now.Sub(l.lastSweep) < l.window {
		return
	}
	l.lastSweep = now
	for key, times := range l.hits {
		if len(l.prune(times, now)) == 0 {
			delete(l.hits, key)
		}
	}
}

// RateRule is one limit of a route: Key says what the attempts are counted per (an empty key means the rule does
// not apply to this request).
type RateRule struct {
	Name   string
	Limit  int
	Window time.Duration
	Key    func(c *gin.Context) string
}

// RateLimit refuses a request with 429 and a Retry-After as soon as one of its rules is over the limit. The rules
// of one middleware share their counters wherever it is mounted, so a route reachable by two paths is limited
// once, not twice.
func RateLimit(rules ...RateRule) gin.HandlerFunc {
	return NewRateLimiter(rules...).Handler()
}

// RateLimiter holds the counters of a set of rules. Every handler it gives shares them, so routes that answer a
// refusal differently (JSON for an app, a redirect for a browser) still count their attempts together.
type RateLimiter struct {
	rules    []RateRule
	limiters []*Limiter
}

func NewRateLimiter(rules ...RateRule) *RateLimiter {
	limiters := make([]*Limiter, len(rules))
	for i, r := range rules {
		limiters[i] = NewLimiter(r.Limit, r.Window)
	}
	return &RateLimiter{rules: rules, limiters: limiters}
}

// Refusal answers a refused request in place of the JSON 429, given the wait in whole seconds (at least 1). It
// returns false, having written nothing, when it has no better answer: the JSON 429 is sent then.
type Refusal func(c *gin.Context, retryAfterSec int) bool

// Handler refuses with the JSON 429.
func (l *RateLimiter) Handler() gin.HandlerFunc {
	return l.HandlerWithRefusal(nil)
}

// HandlerWithRefusal lets refuse answer the refused requests (a page a browser lands on can send it back somewhere
// useful rather than show JSON). Whatever refuse does, a refused request never reaches the handler.
func (l *RateLimiter) HandlerWithRefusal(refuse Refusal) gin.HandlerFunc {
	return func(c *gin.Context) {
		for i, rule := range l.rules {
			key := rule.Key(c)
			if key == "" {
				continue
			}
			if ok, retry := l.limiters[i].Allow(key); !ok {
				seconds := int(math.Ceil(retry.Seconds()))
				if seconds < 1 {
					seconds = 1
				}
				// The rule and the route only: no address, no account (nothing personal in the logs).
				log.Printf("[RATELIMIT] %s %s refused by rule %s, retry in %ds", c.Request.Method, c.FullPath(), rule.Name, seconds)
				c.Header("Retry-After", fmt.Sprint(seconds))
				if refuse == nil || !refuse(c, seconds) {
					c.JSON(http.StatusTooManyRequests, gin.H{
						"error":         "too many requests, try again later",
						"code":          "RATE_LIMITED",
						"retryAfterSec": seconds,
					})
				}
				c.Abort()
				return
			}
		}
		c.Next()
	}
}

// ByUser counts per signed-in account (the userId the authentication middleware set), whatever address it comes
// from: behind the authentication, the account is the unit, and several people behind one address do not share a
// limit. Without a user the rule does not apply (such a request is refused before the handler anyway).
func ByUser(c *gin.Context) string {
	if id := c.GetString("userId"); id != "" {
		return "user:" + id
	}
	return ""
}

// ByIP counts per client address (see the trusted proxies set at start-up: behind a proxy the address is the
// client's only if the proxy is trusted, and it cannot be forged by a header otherwise). An IPv6 client holds a
// whole /64 at least, so its address is counted as that network: changing the last 64 bits is not a new source.
func ByIP(c *gin.Context) string {
	ip := c.ClientIP()
	if ip == "" {
		// No address (an unparsable RemoteAddr): one shared key rather than no limit at all.
		return "unknown"
	}
	return sourceOf(ip)
}

// sourceOf is the key of a client address: itself for IPv4, the /64 network for IPv6.
func sourceOf(ip string) string {
	addr, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	addr = addr.WithZone("")
	if addr.Is4In6() {
		return addr.Unmap().String()
	}
	if addr.Is6() {
		if p, err := addr.Prefix(64); err == nil {
			return p.String()
		}
	}
	return addr.String()
}

// maxKeyLen is the longest account value kept as is in a key: past it (an e-mail address is at most 254) the value
// is replaced by its hash, so a huge value in a body cannot fill the memory of the limiter.
const maxKeyLen = 254

func accountKey(field, value string) string {
	if len(value) > maxKeyLen {
		sum := sha256.Sum256([]byte(value))
		value = "sha256:" + hex.EncodeToString(sum[:])
	}
	return field + ":" + value
}

// ByJSONField counts per the first of the given fields that is filled in the JSON body, case and spaces ignored
// (so "Jane@x.io " and "jane@x.io" are the same account). Put the field the handler looks at first first: when
// a body names two accounts, the handler uses one, and the limit must count that one.
//
// The body is read exactly as the handlers read it (one JSON value decoded by encoding/json into string fields
// of the same names: so the same matching of names whatever their case, the last of two equal names wins, and
// anything after the value is ignored). A body that does not decode, or without any of the fields, makes the
// rule not apply: the handler refuses it before touching an account. The body stays readable for the handler.
func ByJSONField(fields ...string) func(c *gin.Context) string {
	shape := make([]reflect.StructField, len(fields))
	for i, f := range fields {
		shape[i] = reflect.StructField{Name: fmt.Sprintf("F%d", i), Type: reflect.TypeOf(""), Tag: reflect.StructTag(`json:"` + f + `"`)}
	}
	typ := reflect.StructOf(shape)
	return func(c *gin.Context) string {
		raw := bodyBytes(c)
		if len(raw) == 0 {
			return ""
		}
		v := reflect.New(typ)
		_ = json.NewDecoder(bytes.NewReader(raw)).Decode(v.Interface()) // a field of another type stays empty
		for i, f := range fields {
			if value := strings.ToLower(strings.TrimSpace(v.Elem().Field(i).String())); value != "" {
				return accountKey(f, value)
			}
		}
		return ""
	}
}

// ByIPAndJSONField counts per address and account together: one source cannot lock an account out for the others.
func ByIPAndJSONField(fields ...string) func(c *gin.Context) string {
	field := ByJSONField(fields...)
	return func(c *gin.Context) string {
		v := field(c)
		if v == "" {
			return ""
		}
		return ByIP(c) + "|" + v
	}
}

const bodyKey = "ratelimit.body"

// bodyBytes reads the body once per request, and puts it back for the handler. A body that cannot be read (over the
// limit of LimitBody) gives nothing here, and the handler sees the same error. The body is already capped.
func bodyBytes(c *gin.Context) []byte {
	if cached, ok := c.Get(bodyKey); ok {
		return cached.([]byte)
	}
	var raw []byte
	if c.Request.Body != nil && c.Request.Body != http.NoBody {
		read, err := io.ReadAll(c.Request.Body)
		var rest io.Reader = bytes.NewReader(read)
		if err != nil {
			rest = io.MultiReader(rest, failingReader{err})
		} else {
			raw = read
		}
		c.Request.Body = io.NopCloser(rest)
	}
	c.Set(bodyKey, raw)
	return raw
}

// failingReader returns its error on every read.
type failingReader struct{ err error }

func (r failingReader) Read([]byte) (int, error) { return 0, r.err }
