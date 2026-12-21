package chat

import (
	"errors"
	"log"
	"net/http"
	"strings"

	"github.com/Foodstream-io/etchebest/internal/middleware"
	"github.com/Foodstream-io/etchebest/internal/utils"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// GetAllChatsByRoom godoc
// @Summary      Get the chat of a room
// @Description  The messages of a room, oldest first: at most the latest 200. With after (the id of a message of the room), only the ones posted after it.
// @Tags         rooms chats
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        roomId path  string true  "Room ID"
// @Param        after  query string false "ID of the last message the client has"
// @Success      200  {array}   chat.GetChat
// @Failure      500  {object}  map[string]string "error: failed to get chats from room id {roomId}"
// @Router       /api/rooms/{roomId}/chat [get]
func GetAllChatsByRoom(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		roomID := c.Param("roomId")
		chats, err := GetAllChatsByRoomID(db, roomID, c.Query("after"))

		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to get chats from room id " + roomID})
			return
		}
		c.JSON(http.StatusOK, chats)
	}
}

// CreateNewChat godoc
// @Summary      Create chat
// @Description  Posts a new chat to the room and returns it
// @Tags         rooms chats
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        roomId path string        true "Room ID"
// @Param        request body chat.PostChat true "Message"
// @Success      200  {object}  chat.GetChat
// @Failure      400  {object}  map[string]string "error: failed to post a chat"
// @Failure      404  {object}  map[string]string "error: room not found"
// @Failure      500  {object}  map[string]string "error: failed to post a chat"
// @Router       /api/rooms/{roomId}/chat [post]
func CreateNewChat(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var postChat PostChat
		// Message is required (non-nil) and at most MaxMessageLength characters; a blank one is refused too.
		err := c.ShouldBindJSON(&postChat)
		if err != nil && middleware.IsBodyTooLarge(err) {
			c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "request body too large"})
			return
		}
		if err != nil || strings.TrimSpace(*postChat.Message) == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "failed to post a chat"})
			return
		}

		var chat Chat
		roomID := c.Param("roomId")
		userId := utils.GetContextString(c, "userId")

		// Only a room that exists can receive messages: the room ID comes from the URL.
		exists, err := RoomExists(db, roomID)
		if err != nil {
			log.Printf("chat: checking room %s: %v", roomID, err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to post a chat"})
			return
		}
		if !exists {
			c.JSON(http.StatusNotFound, gin.H{"error": "room not found"})
			return
		}

		chat.Message = strings.TrimSpace(*postChat.Message)
		chat.UserID = userId
		chat.RoomID = roomID

		if err := CreateChat(db, &chat); err != nil {
			log.Printf("chat: creating a message in room %s: %v", roomID, err) // never the database error itself to the client
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to post a chat"})
			return
		}
		// The stored message, so that a client can show it at once (and poll ?after=<id> from it).
		created, err := GetChatByID(db, roomID, chat.ID)
		if err != nil || created.ID == "" {
			created = GetChat{ID: chat.ID, Message: chat.Message, CreatedAt: chat.CreatedAt}
		}
		c.JSON(http.StatusOK, created)
	}
}

// DeleteChat godoc
// @Summary      Delete chat
// @Description  Deletes a chat by it's ID
// @Tags         rooms chats
// @Accept       json
// @Produce      json
// @Security     BearerAuth
// @Param        roomId path string true "Room ID"
// @Param        chatId path string true "Chat ID"
// @Success      200  {object}  map[string]string "message: successfully deleted chat"
// @Failure      404  {object}  map[string]string "error: chat not found"
// @Failure      500  {object}  map[string]string "error: failed to delete the chat"
// @Router       /api/admin/rooms/{roomId}/chats/{chatId} [delete]
func DeleteChat(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		chatId := c.Param("chatId")
		roomId := c.Param("roomId")

		err := DeleteChatById(db, roomId, chatId)
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "chat not found"})
			return
		}
		if err != nil {
			log.Printf("chat: deleting %s in room %s: %v", chatId, roomId, err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete the chat"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"message": "successfully deleted chat"})
	}
}
