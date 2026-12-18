package auth

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"

	"github.com/Foodstream-io/etchebest/internal/modules/user"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// OAuth structs
type GoogleTokenResponse struct {
	AccessToken string `json:"access_token"`
	TokenType   string `json:"token_type"`
	IDToken     string `json:"id_token"`
}

type GoogleUserInfo struct {
	ID        string `json:"id"`
	Email     string `json:"email"`
	FirstName string `json:"given_name"`
	LastName  string `json:"family_name"`
	Picture   string `json:"picture"`
	// VerifiedEmail is Google's own statement that the account owner proved the address.
	VerifiedEmail bool `json:"verified_email"`
}

// GoogleStartAuth initiates Google OAuth flow
// @Summary      Start Google OAuth Flow
// @Description  Generates Google OAuth URL and redirects user to Google consent screen
// @Tags         auth
// @Produce      json
// @Param        redirect query string false "Redirect URL after callback (will be stored in state)"
// @Success      302  "Redirects to Google OAuth consent screen"
// @Failure      400  {object}  map[string]string "error: Missing configuration"
// @Router       /api/auth/google [get]
func GoogleStartAuth(googleClientID string, redirectURI string) gin.HandlerFunc {
	return func(c *gin.Context) {
		clientID := googleClientID
		if clientID == "" {
			clientID = os.Getenv("GOOGLE_CLIENT_ID")
		}
		redURI := redirectURI
		if redURI == "" {
			redURI = os.Getenv("GOOGLE_REDIRECT_URI")
		}
		if redURI == "" {
			scheme := "http"
			if c.Request.TLS != nil || c.GetHeader("X-Forwarded-Proto") == "https" {
				scheme = "https"
			}
			redURI = fmt.Sprintf("%s://%s/api/auth/google/callback", scheme, c.Request.Host)
		}

		if clientID == "" {
			c.JSON(http.StatusBadRequest, gin.H{
				"error": "Google OAuth configuration missing. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the environment.",
			})
			return
		}

		// Generate state for CSRF protection
		state := uuid.New().String()

		// Get the callback redirect URL from query params (for client redirect after auth)
		callbackRedirect := c.Query("redirect")
		if callbackRedirect != "" && safeRedirect(callbackRedirect) == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "redirect URL not allowed"})
			return
		}

		// Build Google OAuth URL. prompt=select_account: Google always asks which account to use, rather than
		// reuse the browser session silently (after an account deletion, that silently created a new account).
		googleAuthURL := fmt.Sprintf(
			"https://accounts.google.com/o/oauth2/v2/auth?client_id=%s&redirect_uri=%s&response_type=code&scope=openid+profile+email&prompt=select_account&state=%s",
			url.QueryEscape(clientID),
			url.QueryEscape(redURI),
			url.QueryEscape(state),
		)

		isSecure := c.Request.TLS != nil || c.GetHeader("X-Forwarded-Proto") == "https"

		// If client provided a callback redirect, store it in state cookie for later use
		if callbackRedirect != "" {
			c.SetCookie("oauth_redirect", callbackRedirect, 600, "/", "", isSecure, true)
		}

		// Store state in cookie for validation in callback
		c.SetCookie("oauth_state", state, 600, "/", "", isSecure, true)

		// Redirect to Google
		c.Redirect(http.StatusTemporaryRedirect, googleAuthURL)
	}
}

// GoogleCallback handles Google OAuth callback
// @Summary      Google OAuth Callback
// @Description  Handle Google OAuth callback and authenticate user
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        code query string true "Authorization code from Google"
// @Param        state query string false "State parameter for security"
// @Success      200  {object}  map[string]string "token: JWT token string (no valid oauth_redirect cookie)"
// @Success      307  "Back to the page the sign-in started from (oauth_redirect cookie), with success=1 or error=<code>: access_denied, missing_code, invalid_state, rate_limited (with retryAfterSec), failed_to_exchange_token, invalid_token_response, failed_to_get_user_info, failed_to_link_account, failed_to_create_user, database_error, failed_to_generate_token"
// @Failure      400  {object}  map[string]string "error: Invalid request"
// @Failure      429  {object}  map[string]interface{} "error, code RATE_LIMITED, retryAfterSec (no valid oauth_redirect cookie)"
// @Failure      500  {object}  map[string]string "error: Internal server error"
// @Router       /api/auth/google/callback [get]
// @Router       /api/auth/google/callback [post]
func GoogleCallback(db *gorm.DB, jwtKey []byte, googleClientID string, googleClientSecret string, redirectURI string) gin.HandlerFunc {
	return func(c *gin.Context) {
		clientID := googleClientID
		if clientID == "" {
			clientID = os.Getenv("GOOGLE_CLIENT_ID")
		}
		clientSecret := googleClientSecret
		if clientSecret == "" {
			clientSecret = os.Getenv("GOOGLE_CLIENT_SECRET")
		}
		redURI := redirectURI
		if redURI == "" {
			redURI = os.Getenv("GOOGLE_REDIRECT_URI")
		}
		if redURI == "" {
			scheme := "http"
			if c.Request.TLS != nil || c.GetHeader("X-Forwarded-Proto") == "https" {
				scheme = "https"
			}
			redURI = fmt.Sprintf("%s://%s/api/auth/google/callback", scheme, c.Request.Host)
		}

		code := c.Query("code")
		state := c.Query("state")

		// The page the sign-in started from (checked again: the cookie is only trusted if it still passes the
		// allowlist). Every failure sends the browser back there with error=<code>, rather than leave it on a JSON
		// page; without one (an API client), the failure is answered in JSON.
		callbackRedirect, _ := c.Cookie("oauth_redirect")
		callbackRedirect = safeRedirect(callbackRedirect)
		fail := func(status int, errorCode, message string) {
			// The state is single-use: a failed sign-in starts again from the beginning.
			clearOAuthCookies(c)
			if callbackRedirect != "" {
				c.Redirect(http.StatusTemporaryRedirect, withParams(callbackRedirect, url.Values{"error": {errorCode}}))
			} else {
				c.JSON(status, gin.H{"error": message})
			}
		}

		if code == "" {
			// Google sends error=access_denied when the user cancels on its consent screen.
			if c.Query("error") == "access_denied" {
				fail(http.StatusBadRequest, "access_denied", "authorization code not provided")
			} else {
				fail(http.StatusBadRequest, "missing_code", "authorization code not provided")
			}
			return
		}

		// Validate state (CSRF protection)
		storedState, err := c.Cookie("oauth_state")
		if err != nil || storedState != state {
			fail(http.StatusBadRequest, "invalid_state", "invalid state parameter")
			return
		}

		// Exchange code for token
		tokenURL := "https://oauth2.googleapis.com/token"
		data := map[string]string{
			"code":          code,
			"client_id":     clientID,
			"client_secret": clientSecret,
			"redirect_uri":  redURI,
			"grant_type":    "authorization_code",
		}

		// Make request to get token
		resp, err := http.PostForm(tokenURL, convertMapToURLValues(data))
		if err != nil {
			fail(http.StatusInternalServerError, "failed_to_exchange_token", "failed to exchange code for token")
			return
		}
		defer resp.Body.Close()

		var tokenResp GoogleTokenResponse
		if err := json.NewDecoder(resp.Body).Decode(&tokenResp); err != nil {
			fail(http.StatusInternalServerError, "invalid_token_response", "failed to decode token response")
			return
		}

		// Get user info
		userInfo, err := getGoogleUserInfo(c.Request.Context(), tokenResp.AccessToken)
		if err != nil {
			fail(http.StatusInternalServerError, "failed_to_get_user_info", "failed to get user info from Google")
			return
		}

		cleanOAuthEmail := strings.ToLower(strings.TrimSpace(userInfo.Email))

		// Check if user exists by Google ID
		var existingUser user.User
		result := db.Where("google_id = ?", userInfo.ID).First(&existingUser)

		if result.Error == gorm.ErrRecordNotFound {
			// Check if user exists by email
			emailResult := db.Where("LOWER(email) = ?", cleanOAuthEmail).First(&existingUser)
			if emailResult.Error == nil {
				// Link Google account to existing user
				if !existingUser.IsAccountVerified {
					// Scramble password to prevent pre-account takeover if account was unverified
					randomPass, _ := bcrypt.GenerateFromPassword([]byte(uuid.New().String()), bcrypt.DefaultCost)
					existingUser.Password = string(randomPass)
				}
				existingUser.GoogleID = &userInfo.ID
				existingUser.OAuthProvider = strPtr("google")
				existingUser.IsAccountVerified = true
				existingUser.IsEmailVerified = true
				if existingUser.ProfileImageURL == "" && userInfo.Picture != "" {
					existingUser.ProfileImageURL = userInfo.Picture
				}
				if err := db.Save(&existingUser).Error; err != nil {
					fail(http.StatusInternalServerError, "failed_to_link_account", "failed to link account")
					return
				}
			} else {
				// Create new user
				// Only set ProfileImageURL if Google provided a picture
				profileImageURL := ""
				if userInfo.Picture != "" {
					profileImageURL = userInfo.Picture
				}
				newUser := user.User{
					ID:                uuid.New().String(),
					Email:             cleanOAuthEmail,
					FirstName:         userInfo.FirstName,
					LastName:          userInfo.LastName,
					Username:          generateUsername(userInfo.FirstName, userInfo.LastName),
					ProfileImageURL:   profileImageURL,
					GoogleID:          &userInfo.ID,
					OAuthProvider:     strPtr("google"),
					Password:          uuid.New().String(), // Random password for OAuth users
					Role:              user.USER,
					IsAccountVerified: true,
					IsEmailVerified:   true,
				}

				if err := db.Create(&newUser).Error; err != nil {
					fail(http.StatusInternalServerError, "failed_to_create_user", "failed to create user")
					return
				}
				existingUser = newUser
			}
		} else if result.Error != nil {
			fail(http.StatusInternalServerError, "database_error", "database error")
			return
		}

		// Generate JWT token
		token, err := GenerateJWT(&existingUser, jwtKey)
		if err != nil {
			fail(http.StatusInternalServerError, "failed_to_generate_token", "failed to generate token")
			return
		}

		clearOAuthCookies(c)

		// The web apps authenticate with the httpOnly cookie: the token never travels in a URL.
		SetSessionCookie(c, token, true)

		if callbackRedirect != "" {
			c.Redirect(http.StatusTemporaryRedirect, withParams(callbackRedirect, url.Values{"success": {"1"}}))
		} else {
			// Otherwise return JSON (for API/mobile usage)
			c.JSON(http.StatusOK, gin.H{"token": token, "userId": existingUser.ID})
		}
	}
}

// GoogleCallbackRateLimited answers a Google callback refused by the rate limit the way the callback answers its
// own failures: it sends the browser back to the page the sign-in started from, with error=rate_limited and the
// wait in retryAfterSec, rather than leave it on a JSON page. That page is the one of the oauth_redirect cookie,
// only if it passes safeRedirect, as in the callback. Without one, it returns false having written nothing (the
// callback answers JSON then too).
func GoogleCallbackRateLimited(c *gin.Context, retryAfterSec int) bool {
	target, _ := c.Cookie("oauth_redirect")
	target = safeRedirect(target)
	if target == "" {
		return false
	}
	clearOAuthCookies(c)
	c.Redirect(http.StatusTemporaryRedirect, withParams(target, url.Values{
		"error":         {"rate_limited"},
		"retryAfterSec": {strconv.Itoa(retryAfterSec)},
	}))
	return true
}

// clearOAuthCookies ends the sign-in in progress: its state and its return page are used once, whatever the outcome.
func clearOAuthCookies(c *gin.Context) {
	isSecure := isSecureRequest(c)
	c.SetCookie("oauth_state", "", -1, "/", "", isSecure, true)
	c.SetCookie("oauth_redirect", "", -1, "/", "", isSecure, true)
}

// Helper functions
func convertMapToURLValues(data map[string]string) map[string][]string {
	result := make(map[string][]string)
	for key, value := range data {
		result[key] = []string{value}
	}
	return result
}

func generateUsername(firstName string, lastName string) string {
	return fmt.Sprintf("%s%s_%s", firstName, lastName, uuid.New().String()[:8])
}

func strPtr(s string) *string {
	return &s
}

// Logout clears the authentication session cookies
func Logout() gin.HandlerFunc {
	return func(c *gin.Context) {
		ClearSessionCookie(c)
		c.JSON(http.StatusOK, gin.H{"message": "logged out successfully"})
	}
}
