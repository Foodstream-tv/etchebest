package live

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func replayServer(db *gorm.DB) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/replays-storage/*filepath", ServeReplay(db))
	return r
}

func get(r *gin.Engine, url string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, url, nil))
	return w
}

func TestAPublishedReplayIsServed(t *testing.T) {
	db := testDB(t)
	t.Chdir(t.TempDir())
	replayFixture(t, db, "room-1")

	w := get(replayServer(db), "/replays-storage/room-1/master.m3u8")
	if w.Code != http.StatusOK || w.Body.String() != "x" {
		t.Fatalf("status %d body %q", w.Code, w.Body.String())
	}
}

func TestAReplayNoLongerPublishedIsNotServed(t *testing.T) {
	cases := map[string]func(*testing.T, *gorm.DB, Live){
		"removed": func(t *testing.T, db *gorm.DB, l Live) {
			now := time.Now()
			db.Model(&l).Updates(map[string]any{"replay_removed_at": now})
		},
		"live deleted": func(t *testing.T, db *gorm.DB, l Live) {
			db.Delete(&l)
		},
		"never written": func(t *testing.T, db *gorm.DB, l Live) {
			db.Model(&l).Update("has_replay", false)
		},
	}
	for name, unpublish := range cases {
		t.Run(name, func(t *testing.T) {
			db := testDB(t)
			t.Chdir(t.TempDir())
			l := replayFixture(t, db, "room-1")
			unpublish(t, db, l) // the files stay on disk, as when their deletion failed

			if w := get(replayServer(db), "/replays-storage/room-1/master.m3u8"); w.Code != http.StatusNotFound {
				t.Fatalf("status %d, want 404", w.Code)
			}
		})
	}
}

func TestReplayPathsCannotLeaveTheirFolder(t *testing.T) {
	db := testDB(t)
	t.Chdir(t.TempDir())
	replayFixture(t, db, "room-1")
	if err := os.WriteFile(filepath.Join("storage", "secret.txt"), []byte("secret"), 0644); err != nil {
		t.Fatal(err)
	}

	for _, url := range []string{
		"/replays-storage/room-1/../../secret.txt",
		"/replays-storage/room-1/%2e%2e/%2e%2e/secret.txt",
		"/replays-storage/../secret.txt",
		"/replays-storage/room-1",
		"/replays-storage/room-1/",
	} {
		if w := get(replayServer(db), url); w.Code == http.StatusOK {
			t.Errorf("%s: served (%q)", url, w.Body.String())
		}
	}
}

func TestARunningLiveCannotBeDeleted(t *testing.T) {
	db := testDB(t)
	l := Live{RoomID: "room-run", Title: "Tarte", UserID: "host", Status: "live"}
	if err := db.Create(&l).Error; err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) { c.Set("userId", "host") })
	r.DELETE("/lives/:id", DeleteLive(db))

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodDelete, "/lives/room-run", nil))
	if w.Code != http.StatusConflict {
		t.Fatalf("status %d, want 409", w.Code)
	}
	var n int64
	db.Model(&Live{}).Where("id = ?", l.ID).Count(&n)
	if n != 1 {
		t.Fatal("the running live must be kept")
	}
}
