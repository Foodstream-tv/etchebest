package live

import (
	"errors"

	"github.com/jackc/pgx/v5/pgconn"
	"gorm.io/gorm"
)

// ActiveLiveIndex lets a user hold one live at most that is running or scheduled. Two requests that both pass
// the check of the handler (a double click) cannot then both insert one.
const ActiveLiveIndex = "idx_lives_one_active_per_user"

// EnsureActiveLiveIndex creates ActiveLiveIndex. It fails while a user still holds several active lives: the
// handler's own check keeps working meanwhile, and the next boot tries again.
func EnsureActiveLiveIndex(db *gorm.DB) error {
	return db.Exec("CREATE UNIQUE INDEX IF NOT EXISTS " + ActiveLiveIndex +
		" ON lives (user_id) WHERE status IN ('live', 'scheduled')").Error
}

// IsActiveLiveConflict says whether err is the refusal of ActiveLiveIndex.
func IsActiveLiveConflict(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == ActiveLiveIndex
}
