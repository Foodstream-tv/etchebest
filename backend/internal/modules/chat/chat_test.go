package chat

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/Foodstream-io/etchebest/internal/middleware"
	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func chatRouter(db *gorm.DB) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) { c.Set("userId", "user-1") })
	r.POST("/rooms/:roomId/chat", CreateNewChat(db))
	return r
}

func postChat(r *gin.Engine, roomID, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/rooms/"+roomID+"/chat", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

// A nil database: a refused message must be answered before anything touches the database.
func TestAMalformedMessageIsRefusedBeforeTheDatabase(t *testing.T) {
	r := chatRouter(nil)
	cases := map[string]string{
		"empty object":    `{}`,
		"null message":    `{"message":null}`,
		"empty message":   `{"message":""}`,
		"blank message":   `{"message":"   \n\t "}`,
		"not json":        `message`,
		"wrong type":      `{"message":42}`,
		"too long":        `{"message":"` + strings.Repeat("a", MaxMessageLength+1) + `"}`,
		"too long, utf-8": `{"message":"` + strings.Repeat("é", MaxMessageLength+1) + `"}`,
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			if w := postChat(r, "room-1", body); w.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400 (%s)", w.Code, w.Body.String())
			}
		})
	}
}

func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_DSN")
	if dsn == "" {
		t.Skip("TEST_DATABASE_DSN not set: skipping the Postgres integration test")
	}
	admin, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if err := admin.Exec("CREATE SCHEMA IF NOT EXISTS chat_test").Error; err != nil {
		t.Fatal(err)
	}
	// Each test opens its own pools: release them, or Postgres refuses clients past max_connections.
	if sqlDB, err := admin.DB(); err == nil {
		_ = sqlDB.Close()
	}
	db, err := gorm.Open(postgres.Open(dsn+" search_path=chat_test"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if sqlDB, err := db.DB(); err == nil {
			_ = sqlDB.Close()
		}
	})
	for _, stmt := range []string{
		"DROP TABLE IF EXISTS chats", "DROP TABLE IF EXISTS lives",
		"CREATE TABLE lives (id serial PRIMARY KEY, room_id text)",
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatal(err)
		}
	}
	if err := db.AutoMigrate(&Chat{}); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestAMessageIsStoredOnlyInARoomThatExists(t *testing.T) {
	db := testDB(t)
	if err := db.Exec("INSERT INTO lives (room_id) VALUES ('room-1')").Error; err != nil {
		t.Fatal(err)
	}
	r := chatRouter(db)

	if w := postChat(r, "room-1", `{"message":"bonjour"}`); w.Code != http.StatusOK {
		t.Fatalf("a message in an existing room: %d %s", w.Code, w.Body.String())
	}
	if w := postChat(r, "invented-room", `{"message":"bonjour"}`); w.Code != http.StatusNotFound {
		t.Fatalf("a message in a room nobody created: %d, want 404", w.Code)
	}
	var stored int64
	db.Model(&Chat{}).Count(&stored)
	if stored != 1 {
		t.Fatalf("%d messages stored, want exactly the one of the existing room", stored)
	}
}

func TestADatabaseErrorIsNeverSentToTheClient(t *testing.T) {
	db := testDB(t)
	if err := db.Exec("INSERT INTO lives (room_id) VALUES ('room-1')").Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Exec("DROP TABLE chats").Error; err != nil { // makes the insert fail
		t.Fatal(err)
	}
	w := postChat(chatRouter(db), "room-1", `{"message":"hello"}`)
	if w.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", w.Code)
	}
	for _, leak := range []string{"chats", "relation", "SQLSTATE", "pq", "pgconn"} {
		if strings.Contains(w.Body.String(), leak) {
			t.Fatalf("the response leaks %q: %s", leak, w.Body.String())
		}
	}
}

// A struct tag cannot use the constant: this keeps the three copies of the limit in step.
func TestTheMessageLimitIsTheSameInTheConstantTheBindingAndTheColumn(t *testing.T) {
	post, _ := reflect.TypeOf(PostChat{}).FieldByName("Message")
	if want := fmt.Sprintf("max=%d", MaxMessageLength); !strings.Contains(post.Tag.Get("binding"), want) {
		t.Fatalf("PostChat binding tag %q lacks %q", post.Tag.Get("binding"), want)
	}
	col, _ := reflect.TypeOf(Chat{}).FieldByName("Message")
	if want := fmt.Sprintf("varchar(%d)", MaxMessageLength); !strings.Contains(col.Tag.Get("gorm"), want) {
		t.Fatalf("Chat gorm tag %q lacks %q", col.Tag.Get("gorm"), want)
	}
}

func TestAnOversizeMessageBodyIsAnsweredWith413(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) { c.Set("userId", "user-1") })
	r.POST("/rooms/:roomId/chat", middleware.LimitBody(1<<10), CreateNewChat(nil))
	big := `{"message":"` + strings.Repeat("a", 1<<20) + `"}`
	for name, announce := range map[string]int64{"announced": int64(len(big)), "chunked": -1} {
		req := httptest.NewRequest(http.MethodPost, "/rooms/r/chat", strings.NewReader(big))
		req.ContentLength = announce
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusRequestEntityTooLarge {
			t.Fatalf("%s: status %d, want 413", name, w.Code)
		}
	}
}

func TestTheStoredMessageIsTrimmed(t *testing.T) {
	db := testDB(t)
	if err := db.Exec("INSERT INTO lives (room_id) VALUES ('room-1')").Error; err != nil {
		t.Fatal(err)
	}
	if w := postChat(chatRouter(db), "room-1", `{"message":"\n\n  bonjour  \n"}`); w.Code != http.StatusOK {
		t.Fatalf("status %d: %s", w.Code, w.Body.String())
	}
	var c Chat
	if err := db.First(&c).Error; err != nil || c.Message != "bonjour" {
		t.Fatalf("stored %q, %v", c.Message, err)
	}
}

func chatReadRouter(db *gorm.DB) *gin.Engine {
	r := chatRouter(db)
	r.GET("/rooms/:roomId/chat", GetAllChatsByRoom(db))
	r.DELETE("/rooms/:roomId/chats/:chatId", DeleteChat(db))
	return r
}

func withUsersAndRoom(t *testing.T, db *gorm.DB) {
	t.Helper()
	for _, stmt := range []string{
		"DROP TABLE IF EXISTS users",
		"CREATE TABLE users (id text PRIMARY KEY, username text)",
		"INSERT INTO users VALUES ('user-1', 'chef')",
		"INSERT INTO lives (room_id) VALUES ('room-1'), ('room-2')",
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatal(err)
		}
	}
}

func getChat(t *testing.T, r *gin.Engine, url string) []GetChat {
	t.Helper()
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, url, nil))
	if w.Code != http.StatusOK {
		t.Fatalf("GET %s: %d %s", url, w.Code, w.Body.String())
	}
	var got []GetChat
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	return got
}

// The chat is polled every few seconds by every viewer: it returns the latest window, and only the new
// messages when the client says what it has.
func TestTheChatReturnsTheLatestWindowThenOnlyTheNewMessages(t *testing.T) {
	db := testDB(t)
	withUsersAndRoom(t, db)
	r := chatReadRouter(db)
	base := time.Now().Add(-time.Hour)
	for i := 0; i < ChatWindow+5; i++ {
		c := Chat{ID: fmt.Sprintf("m%03d", i), UserID: "user-1", RoomID: "room-1", Message: fmt.Sprint(i), CreatedAt: base.Add(time.Duration(i) * time.Second)}
		if err := db.Create(&c).Error; err != nil {
			t.Fatal(err)
		}
	}
	if err := db.Create(&Chat{ID: "other", UserID: "user-1", RoomID: "room-2", Message: "elsewhere"}).Error; err != nil {
		t.Fatal(err)
	}

	all := getChat(t, r, "/rooms/room-1/chat")
	if len(all) != ChatWindow {
		t.Fatalf("%d messages, want the latest %d", len(all), ChatWindow)
	}
	if all[0].ID != "m005" || all[len(all)-1].ID != fmt.Sprintf("m%03d", ChatWindow+4) {
		t.Fatalf("window %s..%s, want the latest ones, oldest first", all[0].ID, all[len(all)-1].ID)
	}
	if all[0].Username != "chef" || all[0].CreatedAt.IsZero() {
		t.Fatalf("message %+v lacks its author or date", all[0])
	}

	next := getChat(t, r, "/rooms/room-1/chat?after=m200")
	if len(next) != 4 || next[0].ID != "m201" || next[3].ID != "m204" {
		t.Fatalf("after m200: %+v, want m201..m204", next)
	}
	if got := getChat(t, r, "/rooms/room-1/chat?after=m204"); len(got) != 0 {
		t.Fatalf("after the last message: %+v, want none", got)
	}
	// A message of another room, or one that was deleted, is no cursor: the latest window is returned.
	if got := getChat(t, r, "/rooms/room-1/chat?after=other"); len(got) != ChatWindow {
		t.Fatalf("after a message of another room: %d messages, want the window", len(got))
	}
	if got := getChat(t, r, "/rooms/room-3/chat"); got == nil || len(got) != 0 {
		t.Fatalf("an empty chat must be [] (not null): %+v", got)
	}
}

func TestAPostedMessageIsReturnedAndAMissingOneCannotBeDeleted(t *testing.T) {
	db := testDB(t)
	withUsersAndRoom(t, db)
	r := chatReadRouter(db)

	w := postChat(r, "room-1", `{"message":"bonjour"}`)
	var created GetChat
	if err := json.Unmarshal(w.Body.Bytes(), &created); err != nil || created.ID == "" ||
		created.Message != "bonjour" || created.Username != "chef" {
		t.Fatalf("POST answered %d %q, want the stored message", w.Code, w.Body.String())
	}

	del := func(id string) int {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodDelete, "/rooms/room-1/chats/"+id, nil))
		return w.Code
	}
	if code := del("missing"); code != http.StatusNotFound {
		t.Fatalf("deleting a missing message: %d, want 404", code)
	}
	if code := del(created.ID); code != http.StatusOK {
		t.Fatalf("deleting the message: %d, want 200", code)
	}
}
