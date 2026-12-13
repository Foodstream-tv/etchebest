package room

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	liveModule "github.com/Foodstream-io/etchebest/internal/modules/live"
	tagModule "github.com/Foodstream-io/etchebest/internal/modules/tag"
	"github.com/Foodstream-io/etchebest/internal/modules/user"
)

func TestValidateCreateRequest(t *testing.T) {
	now := time.Date(2030, 6, 1, 12, 0, 0, 0, time.UTC)
	at := func(d time.Duration) *string {
		s := now.Add(d).Format(time.RFC3339)
		return &s
	}
	tags := func(n int) []string {
		out := make([]string, n)
		for i := range out {
			out[i] = "tag"
		}
		return out
	}

	valid := map[string]Request{
		"minimal":              {Name: "Brunch"},
		"live now":             {Name: "Brunch", Status: "live"},
		"draft":                {Name: "Brunch", Status: "draft"},
		"scheduled tomorrow":   {Name: "Brunch", Status: "scheduled", ScheduledAt: at(24 * time.Hour)},
		"a clock a bit behind": {Name: "Brunch", Status: "scheduled", ScheduledAt: at(-2 * time.Minute)},
		"longest name":         {Name: strings.Repeat("é", maxLiveNameLength)},
		"recipe description":   {Name: "Brunch", Description: strings.Repeat("a", 20000)},
		"ten tags":             {Name: "Brunch", Tags: tags(maxLiveTags)},
		"three hours":          {Name: "Brunch", DurationMinutes: 180},
	}
	for name, req := range valid {
		if _, err := validateCreateRequest(&req, now); err != nil {
			t.Errorf("%s: refused: %v", name, err)
		}
	}

	blanks := Request{Name: "Brunch", Tags: append([]string{" "}, append(tags(maxLiveTags), "", " Ramen ")[1:]...)}
	if _, err := validateCreateRequest(&blanks, now); err != nil {
		t.Errorf("blank tags: refused: %v", err)
	} else if len(blanks.Tags) != maxLiveTags || blanks.Tags[0] != "tag" || blanks.Tags[maxLiveTags-1] != "Ramen" {
		t.Errorf("blank tags: kept %q", blanks.Tags)
	}

	invalid := map[string]Request{
		"blank name":          {Name: "   "},
		"name too long":       {Name: strings.Repeat("a", maxLiveNameLength+1)},
		"title too long":      {Name: "Brunch", Title: strings.Repeat("a", maxLiveTitleLength+1)},
		"description too big": {Name: "Brunch", Description: strings.Repeat("a", maxLiveDescriptionLength+1)},
		"too many tags":       {Name: "Brunch", Tags: tags(maxLiveTags + 1)},
		"tag too long":        {Name: "Brunch", Tags: []string{strings.Repeat("a", maxLiveTagLength+1)}},
		"negative duration":   {Name: "Brunch", DurationMinutes: -10},
		"endless duration":    {Name: "Brunch", DurationMinutes: maxLiveDurationMinutes + 1},
		"ended":               {Name: "Brunch", Status: "ended"},
		"unknown status":      {Name: "Brunch", Status: "whatever"},
		"past date":           {Name: "Brunch", Status: "scheduled", ScheduledAt: at(-time.Hour)},
		"date too far":        {Name: "Brunch", Status: "scheduled", ScheduledAt: at(400 * 24 * time.Hour)},
		"date not RFC 3339":   {Name: "Brunch", Status: "scheduled", ScheduledAt: func() *string { s := "tomorrow"; return &s }()},
		"bad thumbnail":       {Name: "Brunch", ThumbnailURL: "javascript:alert(1)"},
	}
	for name, req := range invalid {
		if _, err := validateCreateRequest(&req, now); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

func createRoomRouter(t *testing.T, db *gorm.DB, userID string) *gin.Engine {
	t.Helper()
	u := user.User{ID: userID, Email: userID + "@example.com", Password: "x", Username: userID}
	if err := db.Create(&u).Error; err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) { c.Set("userId", userID) })
	r.POST("/rooms", CreateNewRoom(db))
	return r
}

func postRoom(r *gin.Engine, body string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/rooms", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	return w
}

func countRows(t *testing.T, db *gorm.DB, model any) int64 {
	t.Helper()
	var n int64
	if err := db.Model(model).Count(&n).Error; err != nil {
		t.Fatal(err)
	}
	return n
}

func TestCreatingALiveRefusesAnEndedLiveOrAPastDate(t *testing.T) {
	db := testDB(t)
	r := createRoomRouter(t, db, "chef")
	past := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	for _, body := range []string{
		`{"name":"Tarte","status":"ended"}`,
		`{"name":"Tarte","status":"scheduled","scheduledAt":"` + past + `"}`,
	} {
		if w := postRoom(r, body); w.Code != http.StatusBadRequest {
			t.Errorf("%s: status %d (%s)", body, w.Code, w.Body.String())
		}
	}
	if n := countRows(t, db, &liveModule.Live{}); n != 0 {
		t.Errorf("%d live(s) created", n)
	}
	if n := countRows(t, db, &Room{}); n != 0 {
		t.Errorf("%d room(s) created", n)
	}
}

// A double click: the requests all pass the handler's check before any of them inserts. The tag is new, so they
// also all try to create it.
func TestSimultaneousCreationsMakeASingleLive(t *testing.T) {
	db := testDB(t)
	if err := liveModule.EnsureActiveLiveIndex(db); err != nil {
		t.Fatal(err)
	}
	r := createRoomRouter(t, db, "chef")
	body := `{"name":"Tarte","status":"scheduled","tags":["Tarte tatin"],"scheduledAt":"` +
		time.Now().Add(24*time.Hour).UTC().Format(time.RFC3339) + `"}`

	const requests = 6
	codes := make([]int, requests)
	bodies := make([]string, requests)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range requests {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			w := postRoom(r, body)
			codes[i], bodies[i] = w.Code, w.Body.String()
		}()
	}
	close(start)
	wg.Wait()

	var created struct {
		RoomID string `json:"roomId"`
	}
	ok := 0
	for i, code := range codes {
		if code == http.StatusOK {
			ok++
			if err := json.Unmarshal([]byte(bodies[i]), &created); err != nil {
				t.Fatal(err)
			}
			// Every room created is in memory: removed even when the test fails below.
			roomID := created.RoomID
			t.Cleanup(func() { removeLiveRoom(roomID) })
		} else if code != http.StatusConflict {
			t.Errorf("request %d: status %d (%s)", i, code, bodies[i])
		}
	}
	if ok != 1 {
		t.Fatalf("%d creations succeeded, want 1: %v", ok, codes)
	}
	for i, code := range codes {
		if code == http.StatusConflict && !strings.Contains(bodies[i], created.RoomID) {
			t.Errorf("request %d: the conflict does not name the live created: %s", i, bodies[i])
		}
	}
	// The losers' rooms were rolled back with their live.
	if n := countRows(t, db, &liveModule.Live{}); n != 1 {
		t.Errorf("%d lives, want 1", n)
	}
	if n := countRows(t, db, &Room{}); n != 1 {
		t.Errorf("%d rooms, want 1", n)
	}
}

func TestTheConflictNamesTheActiveLive(t *testing.T) {
	db := testDB(t)
	r := createRoomRouter(t, db, "chef")
	existing := liveModule.Live{RoomID: "room-1", Title: "Tarte", UserID: "chef", Status: "scheduled"}
	if err := db.Create(&existing).Error; err != nil {
		t.Fatal(err)
	}

	w := postRoom(r, `{"name":"Quiche","status":"live"}`)
	if w.Code != http.StatusConflict {
		t.Fatalf("status %d (%s)", w.Code, w.Body.String())
	}
	var got struct {
		Error  string `json:"error"`
		Code   string `json:"code"`
		RoomID string `json:"roomId"`
		LiveID uint   `json:"liveId"`
		Status string `json:"status"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Error != activeLiveConflictMessage || got.Code != "LIVE_ALREADY_ACTIVE" ||
		got.RoomID != "room-1" || got.LiveID != existing.ID || got.Status != "scheduled" {
		t.Errorf("conflict body: %+v", got)
	}
}

func TestADraftIsSavedNextToAnActiveLive(t *testing.T) {
	db := testDB(t)
	if err := liveModule.EnsureActiveLiveIndex(db); err != nil {
		t.Fatal(err)
	}
	r := createRoomRouter(t, db, "chef")
	if err := db.Create(&liveModule.Live{RoomID: "room-1", Title: "Tarte", UserID: "chef", Status: "scheduled"}).Error; err != nil {
		t.Fatal(err)
	}

	w := postRoom(r, `{"name":"Quiche","status":"draft"}`)
	if w.Code != http.StatusOK {
		t.Fatalf("status %d (%s)", w.Code, w.Body.String())
	}
	var created struct {
		RoomID string `json:"roomId"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	removeLiveRoom(created.RoomID)
}

// Two creations with the same new tag: the other request inserts it between this one's lookup and its insert.
func TestATagCreatedMeanwhileIsReused(t *testing.T) {
	db := testDB(t)
	var once sync.Once
	err := db.Callback().Create().Before("gorm:create").Register("test:tag_created_meanwhile", func(tx *gorm.DB) {
		if tx.Statement.Table != "tags" {
			return
		}
		once.Do(func() {
			if err := db.Exec("INSERT INTO tags (name, slug, is_active, created_at, updated_at) VALUES (?, ?, true, now(), now())",
				"Tarte tatin", "tarte-tatin").Error; err != nil {
				t.Error(err)
			}
		})
	})
	if err != nil {
		t.Fatal(err)
	}

	tag, err := resolveOrCreateTag(db, "Tarte tatin")
	if err != nil {
		t.Fatalf("refused: %v", err)
	}
	if tag.ID == 0 || tag.Slug != "tarte-tatin" {
		t.Errorf("tag %+v", tag)
	}
	if n := countRows(t, db, &tagModule.Tag{}); n != 1 {
		t.Errorf("%d tags, want 1", n)
	}
}
