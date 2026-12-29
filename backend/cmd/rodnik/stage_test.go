package main

import (
	"fmt"
	"net/http"
	"os"
	"os/user"
	"path/filepath"
	"testing"

	"rodnik/internal/testpostgres"
)

func TestStage(t *testing.T) {
	t.Setenv("TELEGRAM_CLIENT_ID", "101001")
	account, err := user.Current()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("PGSERVICE", "")
	t.Setenv("PGPORT", "5432")
	t.Setenv("PGDATABASE", "postgres")
	t.Setenv("PGUSER", account.Username)
	t.Setenv("PGPASSWORD", "test-only")
	t.Setenv("PGSSLMODE", "disable")
	t.Setenv("PGHOST", "")
	if _, err := stageDB(); err == nil {
		t.Fatal("missing PGHOST must not select a default server")
	}

	var running http.Handler
	err = testpostgres.WithCluster(func(dir string) error {
		t.Setenv("PGHOST", dir)
		db, err := stageDB()
		if err != nil {
			return err
		}
		defer db.Close()
		var actual string
		if err := db.QueryRow("SHOW data_directory").Scan(&actual); err != nil {
			return err
		}
		if actual != filepath.Join(dir, "data") {
			return fmt.Errorf("unexpected cluster: %s", actual)
		}
		for range 2 {
			if err := migrateStage(db, "../../migrations"); err != nil {
				return err
			}
		}
		var clean bool
		if err := db.QueryRow(`SELECT to_regclass('probe_records') IS NULL
			AND count(*) = 1 FROM goose_db_version WHERE version_id = 0 AND is_applied`).Scan(&clean); err != nil {
			return err
		}
		if !clean {
			t.Error("expected one initial version and no local probe")
		}
		static := t.TempDir()
		if err := os.WriteFile(filepath.Join(static, "index.html"), []byte("stage"), 0600); err != nil {
			return err
		}
		h := stageRoutes(db, static)
		running = h
		request(t, h, "POST", "/api/access/telegram", "", "1", 200)
		if w := request(t, h, "GET", "/", "", "", 200); w.Body.String() != "stage" {
			t.Error("stage page missing")
		}
		request(t, h, "GET", records+"/unknown", "", "", 404)
		request(t, h, "POST", records, payload, "1", 404)
		request(t, h, "GET", "/readyz", "", "", 200)

		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	err = testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		// A later release must apply a migration only once, even on redeploy.
		release := t.TempDir()
		sql := "-- +goose Up\nCREATE TABLE release_marker (id integer PRIMARY KEY);\n"
		if err := os.WriteFile(filepath.Join(release, "00001_release_marker.sql"), []byte(sql), 0600); err != nil {
			return err
		}
		if err := migrateStage(db, release); err != nil {
			return err
		}
		if _, err := db.Exec("INSERT INTO release_marker VALUES (1)"); err != nil {
			return err
		}
		if err := migrateStage(db, release); err != nil {
			return err
		}
		var id int
		return db.QueryRow("SELECT id FROM release_marker WHERE id = 1").Scan(&id)
	})
	if err != nil {
		t.Fatal(err)
	}
	// The private cluster and its socket have gone away.
	db, err := stageDB()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := initializeStage(db, t.TempDir(), "", ""); err == nil {
		t.Fatal("must not serve while stage sessions cannot be revoked")
	}
	w := request(t, running, "GET", "/readyz", "", "", 503)
	if w.Body.String() != "unavailable\n" {
		t.Error("unexpected failure response")
	}
}
