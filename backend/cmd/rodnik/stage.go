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
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	handler, err := initializeStageWorker(db, "frontend/dist-stage", os.Getenv("STAGE_LOGINS"), os.Getenv("STAGE_PASSWORD"), ctx)
	if err != nil {
		return err
	}
	server := &http.Server{
		Addr:              ":8080",
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
	}
	return server.ListenAndServe()
}

func migrateStage(db *sql.DB, dir string) error {
	return goose.Up(db, dir)
}

func initializeStage(db *sql.DB, static, logins, password string) (*http.ServeMux, error) {
	return initializeStageWorker(db, static, logins, password, nil)
}

func initializeStageWorker(db *sql.DB, static, logins, password string, worker context.Context) (*http.ServeMux, error) {
	service := access.NewService(db, os.Getenv("TELEGRAM_CLIENT_ID"), os.Getenv("ADMIN_LOGIN"), os.Getenv("ADMIN_PASSWORD"))
	if logins != "" || password != "" {
		if err := service.ConfigureStage(logins, password); err != nil {
			return nil, errors.New("invalid stage family settings")
		}
		if err := tree.PrepareStageFamilies(context.Background(), db, service); err != nil {
			return nil, errors.New("stage family preparation failed")
		}
	} else if err := service.RevokeStageSessions(context.Background()); err != nil {
		return nil, errors.New("stage session revocation failed")
	}
	mux := http.NewServeMux()
	access.Register(mux, service)
	var storage tree.ProfilePhotoStorage
	endpoint, region, bucket := os.Getenv("S3_ENDPOINT"), os.Getenv("S3_REGION"), os.Getenv("S3_BUCKET")
	keyID, secret := os.Getenv("S3_ACCESS_KEY_ID"), os.Getenv("S3_SECRET_ACCESS_KEY")
	if endpoint != "" || region != "" || bucket != "" || keyID != "" || secret != "" {
		var err error
		storage, err = tree.NewS3ProfilePhotoStorage(endpoint, region, bucket, keyID, secret)
		if err != nil {
			return nil, err
		}
	}
	photos := tree.RegisterWithProfilePhotos(mux, db, service, storage)
	if worker != nil {
		go photos.Run(worker)
	}
	files := http.FileServer(http.Dir(static))
	mux.Handle("GET /{$}", files)
	serveIndex := func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, static+"/index.html")
	}
	mux.HandleFunc("GET /admin", serveIndex)
	mux.HandleFunc("GET /stage", serveIndex)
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
	return mux, nil
}
