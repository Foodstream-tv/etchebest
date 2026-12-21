package chat

import "time"

// idx_chats_room_created serves the chat of a room in order (polled by every viewer).
type Chat struct {
	ID        string    `json:"id" gorm:"primaryKey"`
	UserID    string    `json:"userId" gorm:"index"`
	RoomID    string    `json:"roomId" gorm:"index:idx_chats_room_created,priority:1"`
	Message   string    `json:"message" binding:"required" gorm:"type:varchar(500);not null"`
	CreatedAt time.Time `json:"createdAt" gorm:"autoCreateTime;index;index:idx_chats_room_created,priority:2"`
}

// MaxMessageLength is the size of the message column (characters).
const MaxMessageLength = 500

type PostChat struct {
	Message *string `json:"message" binding:"required,max=500"`
}

type GetChat struct {
	ID        string    `json:"id"`
	Username  string    `json:"username"`
	Message   string    `json:"message"`
	CreatedAt time.Time `json:"createdAt"`
}

// ChatWindow is the most messages one request returns: the latest ones (all of them, polled every few seconds
// by every viewer, grew with the live). A client keeps what it has and asks for the next ones with ?after=<id>.
const ChatWindow = 200
