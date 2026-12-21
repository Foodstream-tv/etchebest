package db

import (
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"github.com/joho/godotenv"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Connection pool. Postgres allows 100 connections by default: the API keeps well below, so that psql, a
// migration or a second instance during a deployment still get one.
const (
	maxOpenConns    = 25
	maxIdleConns    = 10
	connMaxLifetime = 30 * time.Minute
	connMaxIdleTime = 5 * time.Minute
)

// slowQuery is logged as a warning: anything slower deserves a look (an index, a query in a loop).
const slowQuery = 200 * time.Millisecond

func InitDB() (*gorm.DB, error) {
	// Only for development, no need to handle the error that Load function returns
	godotenv.Load("../.env")

	env := make(map[string]string)
	required := []string{
		"POSTGRES_HOST",
		"POSTGRES_USER",
		"POSTGRES_PASSWORD",
		"POSTGRES_DB",
		"POSTGRES_PORT",
	}

	for _, key := range required {
		val := os.Getenv(key)
		if val == "" {
			return nil, fmt.Errorf("environment variable %s is missing", key)
		}
		env[key] = val
	}

	dsn := fmt.Sprintf(
		"host=%s user=%s password=%s dbname=%s port=%s sslmode=disable",
		dsnValue(env["POSTGRES_HOST"]),
		dsnValue(env["POSTGRES_USER"]),
		dsnValue(env["POSTGRES_PASSWORD"]),
		dsnValue(env["POSTGRES_DB"]),
		dsnValue(env["POSTGRES_PORT"]),
	)

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		DisableForeignKeyConstraintWhenMigrating: true,
		Logger:                                   newLogger(),
	})
	if err != nil {
		return nil, fmt.Errorf("opening the database: %w", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("getting the database handle: %w", err)
	}
	sqlDB.SetMaxOpenConns(maxOpenConns)
	sqlDB.SetMaxIdleConns(maxIdleConns)
	sqlDB.SetConnMaxLifetime(connMaxLifetime)
	sqlDB.SetConnMaxIdleTime(connMaxIdleTime)
	if err := sqlDB.Ping(); err != nil {
		return nil, fmt.Errorf("reaching the database at %s:%s: %w", env["POSTGRES_HOST"], env["POSTGRES_PORT"], err)
	}
	log.Println("Database connected")

	return db, nil
}

// newLogger logs the errors and the slow queries. A lookup that finds nothing (First on a missing row) is an
// answer, not an error: logging it filled the logs with "record not found".
func newLogger() logger.Interface {
	return logger.New(log.New(os.Stdout, "\r\n", log.LstdFlags), logger.Config{
		SlowThreshold:             slowQuery,
		LogLevel:                  logger.Warn,
		IgnoreRecordNotFoundError: true,
		Colorful:                  false,
	})
}

// dsnValue quotes a value of a key=value connection string, so that a password with a space or a quote does
// not break it (or set another parameter).
func dsnValue(v string) string {
	return "'" + strings.NewReplacer(`\`, `\\`, `'`, `\'`).Replace(v) + "'"
}
