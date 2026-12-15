package live

import (
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// replayRoomIDPattern is the shape of a room id (server-generated UUIDs; short ids in tests): no '.', '/'
// or '\', so it can never name anything outside its own folder.
var replayRoomIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

// replayIsPublished reports whether the live of roomID has a replay that may be watched: one was written,
// and nobody withdrew it since. A live deleted by its host has no row at all.
func replayIsPublished(db *gorm.DB, roomID string) bool {
	var n int64
	err := db.Model(&Live{}).
		Where("room_id = ? AND has_replay = ? AND replay_removed_at IS NULL", roomID, true).
		Count(&n).Error
	return err == nil && n > 0
}

// ServeReplay serves the files of the stored replays ("/<room>/master.m3u8", "/<room>/720p/segment_004.ts")
// only while the database still publishes that replay. Serving the folder as it is would keep a replay
// watchable by its URL after it was removed or deleted whenever its files could not be deleted, and
// would serve the replay of a live whose row no longer exists.
func ServeReplay(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		rel := strings.TrimPrefix(c.Param("filepath"), "/")
		roomID, rest, ok := strings.Cut(rel, "/")
		if !ok || rest == "" || !replayRoomIDPattern.MatchString(roomID) {
			c.Status(http.StatusNotFound)
			return
		}

		base, err := filepath.Abs(filepath.Join(replaysDir, roomID))
		if err != nil {
			c.Status(http.StatusNotFound)
			return
		}
		file := filepath.Join(base, filepath.FromSlash(rest)) // Join cleans "..": checked below anyway
		if !strings.HasPrefix(file, base+string(filepath.Separator)) {
			c.Status(http.StatusNotFound)
			return
		}
		if info, err := os.Stat(file); err != nil || info.IsDir() {
			c.Status(http.StatusNotFound)
			return
		}

		if !replayIsPublished(db, roomID) {
			c.Status(http.StatusNotFound)
			return
		}

		c.File(file)
	}
}
