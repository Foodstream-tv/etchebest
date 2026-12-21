package chat

import (
	"errors"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

func CreateChat(db *gorm.DB, chat *Chat) error {
	chat.ID = uuid.New().String()
	if err := db.Create(&chat).Error; err != nil {
		return err
	}
	return nil
}

// RoomExists tells whether a live (and so a room) with this room ID exists.
func RoomExists(db *gorm.DB, roomID string) (bool, error) {
	var count int64
	if err := db.Table("lives").Where("room_id = ?", roomID).Limit(1).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

// GetAllChatsByRoomID returns the messages of a room, oldest first: at most ChatWindow, the latest ones. With
// afterID (a message of this room), only the messages posted after it; an unknown afterID is ignored.
func GetAllChatsByRoomID(db *gorm.DB, roomID, afterID string) ([]GetChat, error) {
	cursor := ""
	args := []any{roomID}
	if afterID != "" {
		var after Chat
		err := db.Select("id", "created_at").Where("id = ? AND room_id = ?", afterID, roomID).Take(&after).Error
		switch {
		case err == nil:
			cursor = "AND (c.created_at, c.id) > (?, ?)"
			args = append(args, after.CreatedAt, after.ID)
		case !errors.Is(err, gorm.ErrRecordNotFound):
			return nil, err
		}
	}
	args = append(args, ChatWindow)
	chats := []GetChat{}
	err := db.Raw(`
		SELECT * FROM (
			SELECT c.id, u.username, c.message, c.created_at
			FROM chats c
			JOIN users u ON u.id = c.user_id
			WHERE c.room_id = ? `+cursor+`
			ORDER BY c.created_at DESC, c.id DESC
			LIMIT ?
		) latest
		ORDER BY created_at ASC, id ASC
	`, args...).Scan(&chats).Error
	if err != nil {
		return nil, err
	}
	return chats, nil
}

// GetChatByID returns one message of a room with its author's name.
func GetChatByID(db *gorm.DB, roomID, chatID string) (GetChat, error) {
	var chat GetChat
	err := db.Raw(`
		SELECT c.id, u.username, c.message, c.created_at
		FROM chats c
		JOIN users u ON u.id = c.user_id
		WHERE c.room_id = ? AND c.id = ?
	`, roomID, chatID).Scan(&chat).Error
	return chat, err
}

func isChatIdInRoom(db *gorm.DB, roomId string, chatId string) (bool, error) {
	var count int64
	if err := db.Model(&Chat{}).Where("id = ? AND room_id = ?", chatId, roomId).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

func DeleteChatById(db *gorm.DB, roomId string, chatId string) error {
	exists, err := isChatIdInRoom(db, roomId, chatId)
	if err != nil {
		return err
	}
	if !exists {
		return gorm.ErrRecordNotFound
	}
	return db.Delete(&Chat{}, "id = ?", chatId).Error
}
