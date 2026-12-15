package room

import (
	"testing"
	"time"

	liveModule "github.com/Foodstream-io/etchebest/internal/modules/live"
)

func TestEndingALiveRecordsHowLongItRan(t *testing.T) {
	db := testDB(t)
	started := time.Now().Add(-211 * time.Second)
	l := liveModule.Live{RoomID: "room-dur", Title: "Tarte", UserID: "host", Status: "live", StartedAt: &started, Duration: 3600}
	if err := db.Create(&l).Error; err != nil {
		t.Fatal(err)
	}

	markLiveAsEndedByRoomID(db, "room-dur", "")

	var got liveModule.Live
	db.First(&got, l.ID)
	if got.Status != "ended" {
		t.Fatalf("status %q", got.Status)
	}
	if got.Duration < 210 || got.Duration > 215 {
		t.Errorf("duration %d s, want about 211 (the planned 3600 must be replaced)", got.Duration)
	}
}

func TestEndingALiveThatNeverStartedKeepsItsDuration(t *testing.T) {
	db := testDB(t)
	l := liveModule.Live{RoomID: "room-never", Title: "Tarte", UserID: "host", Status: "scheduled", Duration: 3600}
	if err := db.Create(&l).Error; err != nil {
		t.Fatal(err)
	}

	markLiveAsEndedByRoomID(db, "room-never", "")

	var got liveModule.Live
	db.First(&got, l.ID)
	if got.Duration != 3600 {
		t.Errorf("duration %d, want the planned 3600 kept", got.Duration)
	}
}
