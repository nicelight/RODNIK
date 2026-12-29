package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"os"
	"time"

	"rodnik/access"
	"rodnik/tree"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
)

func stageDB() (*sql.DB, error) {
	// Never let a missing setting select the operator's local database.
	for _, name := range []string{"PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD", "PGSSLMODE"} {
		if os.Getenv(name) == "" {
			return nil, fmt.Errorf("missing %s", name)
		}
	}
	cfg, err := pgx.ParseConfig("")
	if err != nil {
		return nil, errors.New("invalid PostgreSQL settings")
	}
	cfg.ConnectTimeout = 5 * time.Second
	return stdlib.OpenDB(*cfg), nil
}

func runStage(migrate bool) error {
	db, err := stageDB()
	if err != nil {
		return err
	}
	defer db.Close()
	if migrate {
		return migrateStage(db, "backend/migrations")
	}
	server := &http.Server{
		Addr:              ":8080",
		Handler:           stageRoutes(db, "frontend/dist-stage"),
		ReadHeaderTimeout: 5 * time.Second,
	}
	return server.ListenAndServe()
}

func migrateStage(db *sql.DB, dir string) error {
	return goose.Up(db, dir)
}

func stageRoutes(db *sql.DB, static string) *http.ServeMux {
	service := access.NewService(db, os.Getenv("TELEGRAM_CLIENT_ID"), os.Getenv("ADMIN_LOGIN"), os.Getenv("ADMIN_PASSWORD"))
	mux := http.NewServeMux()
	access.Register(mux, service)
	tree.Register(mux, db, service)
	files := http.FileServer(http.Dir(static))
	mux.Handle("GET /{$}", files)
	mux.HandleFunc("GET /admin", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, static+"/index.html")
	})
	mux.Handle("GET /assets/{file}", files)
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := db.PingContext(ctx); err != nil {
			http.Error(w, "unavailable", http.StatusServiceUnavailable)
			return
		}
		fmt.Fprintln(w, "ok")
	})
	return mux
}
