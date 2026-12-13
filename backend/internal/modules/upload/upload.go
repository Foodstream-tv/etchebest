package upload

import (
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// Dir is where uploaded images are stored; routes serve it at /api/uploads.
const Dir = "./storage/uploads"

// MaxImageBytes is the largest image accepted (the clients check the same size).
const MaxImageBytes = 5 * 1024 * 1024

// imageExtensions maps each accepted image type, as read from the file's first bytes,
// to the extension it is stored under. The client's declared type and file name are
// not trusted: the extension decides the Content-Type the file is later served with.
var imageExtensions = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/gif":  ".gif",
	"image/webp": ".webp",
}

// UploadImage handles image file uploads.
func UploadImage() gin.HandlerFunc {
	return uploadImageTo(Dir)
}

func uploadImageTo(dir string) gin.HandlerFunc {
	return func(c *gin.Context) {
		file, err := c.FormFile("file")
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Aucun fichier reçu"})
			return
		}

		if file.Size > MaxImageBytes {
			c.JSON(http.StatusBadRequest, gin.H{"error": "L'image ne doit pas dépasser 5 Mo"})
			return
		}

		ext, err := sniffImageExtension(file)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Impossible de lire le fichier"})
			return
		}
		if ext == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Format d'image non supporté (JPG, PNG, GIF, WEBP uniquement)"})
			return
		}

		if err := os.MkdirAll(dir, 0755); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Impossible de créer le dossier de stockage"})
			return
		}

		// A random name: nothing from the client reaches the path.
		filename := uuid.New().String() + ext
		if err := c.SaveUploadedFile(file, filepath.Join(dir, filename)); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Échec de la sauvegarde de l'image"})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"url": "/api/uploads/" + filename,
		})
	}
}

// sniffImageExtension reads the first 512 bytes of the file (all that
// http.DetectContentType looks at) and returns the extension for its type, or ""
// when it is not one of the accepted images.
func sniffImageExtension(file *multipart.FileHeader) (string, error) {
	f, err := file.Open()
	if err != nil {
		return "", err
	}
	defer f.Close()
	head := make([]byte, 512)
	n, err := io.ReadFull(f, head)
	if err != nil && err != io.ErrUnexpectedEOF && err != io.EOF {
		return "", err
	}
	return imageExtensions[http.DetectContentType(head[:n])], nil
}
