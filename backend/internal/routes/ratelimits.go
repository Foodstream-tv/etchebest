package routes

import (
	"time"

	"github.com/Foodstream-io/etchebest/internal/auth"
	"github.com/Foodstream-io/etchebest/internal/middleware"
	"github.com/gin-gonic/gin"
)

// authRateLimits are the limits of the routes that can be tried over and over: signing in, registering, the
// verification codes, the password reset and the Google sign-in. Each is one middleware, so the routes reachable
// by two paths (/api/verify and /api/auth/verify) share their counters and cannot be used to double them.
//
// The limits are per source address and, where the body names an account, per account too:
//   - an address and an account together stop the guessing of one password, and only count that source's own
//     attempts, so a stranger cannot use them to lock the owner out;
//   - an address alone stops one source trying many accounts;
//   - an account alone, at a higher number, stops the same guessing spread over many addresses. This one is shared
//     by everybody who names the account, so a determined stranger can use it up and the owner waits for the window
//     to pass: that is the price of not letting the guessing scale with the number of addresses.
//
// The same goes for the limits on a mail address (registration, code resend, password reset): they are what keeps
// a form from flooding an inbox, and they are shared by everybody who types that address. They are kept small and
// their windows short, so the owner waits minutes, not hours.
//
// The rules of a route are checked in this order, the ones that count a source first: every rule records the
// attempt as soon as it is checked, so a source that is refused must not go on using the account's allowance.
//
// An e-mail address is also a target, not only a login: registering, asking for a code or a reset sends a mail to
// it, so those are limited per address of the mail as well, or the form becomes a way to flood somebody's inbox.
// A body that names an account by userId and by e-mail is counted by the one the handler looks up (userId first).
//
// The Google sign-in has one set of counters and two ways to answer a refusal: googleBrowser is for the callback
// page Google sends the browser to, which goes back to the app with the error as the callback's other failures do;
// google is for the apps, which read the JSON 429.
type authRateLimits struct {
	login, register, verify, resend, forgot, reset, google, googleBrowser gin.HandlerFunc
}

func newAuthRateLimits() authRateLimits {
	scale := 1
	if auth.IsDevMode() {
		scale = 10 // scripts, tests and a developer's retries all come from one machine
	}
	n := func(limit int) int { return limit * scale }
	const minute = time.Minute

	google := middleware.NewRateLimiter(
		middleware.RateRule{Name: "google-source", Limit: n(30), Window: 10 * minute, Key: middleware.ByIP},
	)

	return authRateLimits{
		login: middleware.RateLimit(
			middleware.RateRule{Name: "login-source", Limit: n(60), Window: 15 * minute, Key: middleware.ByIP},
			middleware.RateRule{Name: "login-account-source", Limit: n(5), Window: 15 * minute, Key: middleware.ByIPAndJSONField("email")},
			middleware.RateRule{Name: "login-account", Limit: n(20), Window: 15 * minute, Key: middleware.ByJSONField("email")},
		),
		register: middleware.RateLimit(
			middleware.RateRule{Name: "register-source", Limit: n(10), Window: 60 * minute, Key: middleware.ByIP},
			middleware.RateRule{Name: "register-mail", Limit: n(3), Window: 60 * minute, Key: middleware.ByJSONField("email")},
		),
		verify: middleware.RateLimit(
			middleware.RateRule{Name: "verify-source", Limit: n(40), Window: 10 * minute, Key: middleware.ByIP},
			middleware.RateRule{Name: "verify-account-source", Limit: n(10), Window: 10 * minute, Key: middleware.ByIPAndJSONField("userId", "email")},
		),
		resend: middleware.RateLimit(
			middleware.RateRule{Name: "resend-source", Limit: n(10), Window: 10 * minute, Key: middleware.ByIP},
			middleware.RateRule{Name: "resend-mail", Limit: n(3), Window: 10 * minute, Key: middleware.ByJSONField("userId", "email")},
		),
		forgot: middleware.RateLimit(
			middleware.RateRule{Name: "forgot-source", Limit: n(10), Window: 15 * minute, Key: middleware.ByIP},
			middleware.RateRule{Name: "forgot-mail", Limit: n(3), Window: 15 * minute, Key: middleware.ByJSONField("email")},
		),
		reset: middleware.RateLimit(
			middleware.RateRule{Name: "reset-source", Limit: n(10), Window: 15 * minute, Key: middleware.ByIP},
		),
		google:        google.Handler(),
		googleBrowser: google.HandlerWithRefusal(auth.GoogleCallbackRateLimited),
	}
}

// apiRateLimits are the limits of the signed-in routes that cost the server something each time (a WebRTC
// negotiation, a candidate held in memory, a message stored and broadcast, a file written) or that could be
// repeated to annoy others (reserving and cancelling a place, kicking). They count per account. They are set well
// above what the apps do: the mobile app polls for a renegotiation every 1.2 s (50 a minute), a connection sends a
// few dozen ICE candidates, so a user with the app open on two devices stays far below them; only a script does not.
// What gives something back (cancelling a reservation, leaving a room) has its own count: using up the budget of
// the action it undoes never stops a user from releasing what they hold.
type apiRateLimits struct {
	poll, answer, ice, join, wsTicket, reserve, cancelReserve, createRoom, kick, leave, chat, upload, scrape gin.HandlerFunc
}

func newAPIRateLimits() apiRateLimits {
	scale := 1
	if auth.IsDevMode() {
		scale = 10
	}
	perUser := func(name string, limit int, window time.Duration) gin.HandlerFunc {
		return middleware.RateLimit(middleware.RateRule{Name: name, Limit: limit * scale, Window: window, Key: middleware.ByUser})
	}
	const minute = time.Minute

	return apiRateLimits{
		poll:          perUser("webrtc-poll", 150, minute),
		answer:        perUser("webrtc-answer", 60, minute),
		ice:           perUser("webrtc-ice", 200, minute),
		join:          perUser("webrtc-join", 30, minute),
		wsTicket:      perUser("webrtc-ws-ticket", 30, minute),
		reserve:       perUser("room-reserve", 30, 10*minute),
		cancelReserve: perUser("room-reserve-cancel", 60, 10*minute),
		createRoom:    perUser("room-create", 20, 60*minute),
		kick:          perUser("room-kick", 60, minute),
		leave:         perUser("room-leave", 60, minute),
		chat:          perUser("chat-message", 30, minute),
		upload:        perUser("upload-image", 30, 60*minute),
		// Each import is a server-side fetch of up to 15 s to Marmiton: a person imports a few recipes, not dozens.
		scrape: perUser("scrape-recipe", 20, 10*minute),
	}
}
