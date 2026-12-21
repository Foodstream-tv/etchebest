package db

import (
	"strings"
	"testing"
)

func TestDSNValuesAreQuoted(t *testing.T) {
	for in, want := range map[string]string{
		"plain":            `'plain'`,
		"with space":       `'with space'`,
		`it's`:             `'it\'s'`,
		`back\slash`:       `'back\\slash'`,
		"x sslmode=verify": `'x sslmode=verify'`,
	} {
		if got := dsnValue(in); got != want {
			t.Errorf("dsnValue(%q) = %s, want %s", in, got, want)
		}
	}
}

// The error used to be dropped: the server logged "Database connected" and crashed later on a nil handle.
func TestAnUnreachableDatabaseIsAnError(t *testing.T) {
	t.Setenv("POSTGRES_HOST", "127.0.0.1")
	t.Setenv("POSTGRES_PORT", "1") // nothing listens there
	t.Setenv("POSTGRES_USER", "u")
	t.Setenv("POSTGRES_PASSWORD", "p")
	t.Setenv("POSTGRES_DB", "d")

	db, err := InitDB()
	if err == nil {
		t.Fatal("InitDB succeeded without a database")
	}
	if db != nil {
		t.Error("InitDB must not return a handle with its error")
	}
	if !strings.Contains(err.Error(), "127.0.0.1:1") {
		t.Errorf("the error should say which database was tried: %v", err)
	}
}
