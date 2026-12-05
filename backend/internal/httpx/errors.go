package httpx

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

func InternalError(c *gin.Context, msg string) {
	c.JSON(http.StatusInternalServerError, gin.H{"error": msg})
}

func BadRequest(c *gin.Context, msg string) {
	c.JSON(http.StatusBadRequest, gin.H{"error": msg})
}

func NotFound(c *gin.Context, msg string) {
	c.JSON(http.StatusNotFound, gin.H{"error": msg})
}

// TrustedProxies reads a comma-separated list of addresses or networks (the TRUSTED_PROXIES variable): the proxies
// whose X-Forwarded-For is believed. Empty means none, which is right when the server faces its clients itself: a
// header from anybody else is then ignored and cannot be used to pose as another address. Behind a reverse proxy
// the list must name it, or every client looks like the proxy.
func TrustedProxies(list string) []string {
	var proxies []string
	for _, p := range strings.Split(list, ",") {
		if p = strings.TrimSpace(p); p != "" {
			proxies = append(proxies, p)
		}
	}
	return proxies
}
