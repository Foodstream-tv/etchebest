package upload

import (
	"bytes"
	"encoding/json"
	"image"
	"image/gif"
	"image/jpeg"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func encoded(t *testing.T, encode func(*bytes.Buffer, image.Image) error) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := encode(&buf, image.NewRGBA(image.Rect(0, 0, 4, 4))); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

// post sends content as the "file" field, under the name and type the client claims.
func post(t *testing.T, dir, name, claimedType string, content []byte) *httptest.ResponseRecorder {
	t.Helper()
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	h := textproto.MIMEHeader{}
	h.Set("Content-Disposition", `form-data; name="file"; filename="`+name+`"`)
	h.Set("Content-Type", claimedType)
	part, err := form.CreatePart(h)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = part.Write(content)
	_ = form.Close()

	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.POST("/upload", uploadImageTo(dir))
	req := httptest.NewRequest(http.MethodPost, "/upload", &body)
	req.Header.Set("Content-Type", form.FormDataContentType())
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func stored(t *testing.T, dir string) []string {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil && !os.IsNotExist(err) {
		t.Fatal(err)
	}
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		names = append(names, e.Name())
	}
	return names
}

// The file is stored under the extension of what it holds, whatever the client calls it.
func TestAnImageIsStoredUnderTheExtensionOfItsContent(t *testing.T) {
	for _, tc := range []struct {
		kind    string
		content []byte
		ext     string
	}{
		{"png", encoded(t, func(b *bytes.Buffer, i image.Image) error { return png.Encode(b, i) }), ".png"},
		{"jpeg", encoded(t, func(b *bytes.Buffer, i image.Image) error { return jpeg.Encode(b, i, nil) }), ".jpg"},
		{"gif", encoded(t, func(b *bytes.Buffer, i image.Image) error { return gif.Encode(b, i, nil) }), ".gif"},
		{"webp", []byte("RIFF\x24\x00\x00\x00WEBPVP8 \x18\x00\x00\x00"), ".webp"},
	} {
		t.Run(tc.kind, func(t *testing.T) {
			dir := t.TempDir()
			// A misleading name and type: neither must count.
			w := post(t, dir, "photo.html", "text/html", tc.content)
			if w.Code != http.StatusOK {
				t.Fatalf("status %d (%s), want 200", w.Code, w.Body)
			}
			var resp struct{ URL string }
			if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
				t.Fatal(err)
			}
			name := strings.TrimPrefix(resp.URL, "/api/uploads/")
			if filepath.Ext(name) != tc.ext || strings.Contains(name, "photo") {
				t.Fatalf("url %q, want a random name ending in %s", resp.URL, tc.ext)
			}
			got, err := os.ReadFile(filepath.Join(dir, name))
			if err != nil || !bytes.Equal(got, tc.content) {
				t.Fatalf("stored file: %v, want the uploaded bytes", err)
			}
		})
	}
}

// Anything that is not one of the accepted images is refused, whatever it claims to be, and nothing is kept.
func TestAFileThatIsNotAnImageIsRefused(t *testing.T) {
	for _, tc := range []struct {
		kind    string
		name    string
		content string
	}{
		{"html", "cat.jpg", "<!DOCTYPE html><script>alert(1)</script>"},
		{"svg", "cat.png", `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`},
		{"text", "cat.gif", "just some text"},
		{"pdf", "cat.webp", "%PDF-1.7\n"},
		{"empty", "cat.jpg", ""},
	} {
		t.Run(tc.kind, func(t *testing.T) {
			dir := t.TempDir()
			if w := post(t, dir, tc.name, "image/jpeg", []byte(tc.content)); w.Code != http.StatusBadRequest {
				t.Fatalf("status %d, want 400", w.Code)
			}
			if names := stored(t, dir); len(names) != 0 {
				t.Fatalf("stored %v, want nothing", names)
			}
		})
	}
}

func TestAnImageOverTheSizeLimitIsRefused(t *testing.T) {
	dir := t.TempDir()
	content := append(encoded(t, func(b *bytes.Buffer, i image.Image) error { return png.Encode(b, i) }), make([]byte, MaxImageBytes)...)
	if w := post(t, dir, "big.png", "image/png", content); w.Code != http.StatusBadRequest {
		t.Fatalf("status %d, want 400", w.Code)
	}
	if names := stored(t, dir); len(names) != 0 {
		t.Fatalf("stored %v, want nothing", names)
	}
}
