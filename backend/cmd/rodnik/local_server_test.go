package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"rodnik/internal/localcheck"
	"rodnik/internal/testpostgres"
)

const records = "/_test/records"
const payload = `{"value":"пример 42"}`

func request(t *testing.T, h http.Handler, method, path, body, header string, status int) *httptest.ResponseRecorder {
	t.Helper()
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	if header != "" {
		r.Header.Set("X-Rodnik", header)
	}
	if body != "" {
		r.Header.Set("Content-Type", "application/json")
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != status {
		t.Errorf("%s %s: got %d, want %d", method, path, w.Code, status)
	}
	return w
}

func TestLocalServer(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		if err := testpostgres.Migrate(dir); err != nil {
			return err
		}
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		static := t.TempDir()
		if err := os.WriteFile(filepath.Join(static, "index.html"), []byte("probe"), 0600); err != nil {
			return err
		}
		h := routes(db, static)
		t.Run("local-only", func(t *testing.T) {
			off := routes(nil, static)
			request(t, off, "GET", "/", "", "", 404)
			request(t, off, "POST", records, payload, "1", 404)
			request(t, off, "GET", records+"/unknown", "", "", 404)
			w := request(t, h, "GET", "/", "", "", 200)
			if w.Body.String() != "probe" {
				t.Error("local page missing")
			}
		})
		t.Run("records", func(t *testing.T) { checkRecords(t, h, db) })
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

func checkRecords(t *testing.T, h http.Handler, db *sql.DB) {
	w := request(t, h, "POST", records, payload, "1", 201)
	var saved, got localcheck.TestRecord
	if err := json.Unmarshal(w.Body.Bytes(), &saved); err != nil || saved.Id == "" || saved.Value != "пример 42" {
		t.Fatalf("invalid result: %s", w.Body)
	}
	w = request(t, h, "GET", records+"/"+saved.Id, "", "", 200)
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || saved != got {
		t.Fatalf("saved=%v, read=%v", saved, got)
	}
	for _, bad := range []string{
		`{"Value":"wrong-key"}`, `{"value":""}`, `{"value":2}`, `{}`,
		`{"value":"other","id":"123"}`, payload + payload,
	} {
		request(t, h, "POST", records, bad, "1", 400)
	}
	request(t, h, "POST", records, payload, "", 403)
	request(t, h, "POST", records, payload, "0", 403)
	request(t, h, "GET", records+"/unknown", "", "", 404)
	var unchanged bool
	err := db.QueryRow("SELECT count(*)=1 AND bool_and(id=$1 AND value=$2) FROM probe_records", saved.Id, saved.Value).Scan(&unchanged)
	if err != nil || !unchanged {
		t.Fatalf("unexpected database contents: %v", err)
	}
	t.Logf("POST, GET and single DB row match after refusals: %v", saved)
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	for _, failure := range []*httptest.ResponseRecorder{
		request(t, h, "GET", records+"/"+saved.Id, "", "", 500),
		request(t, h, "POST", records, payload, "1", 500),
	} {
		if failure.Body.Len() != 0 {
			t.Errorf("unexpected error details: %s", failure.Body)
		}
	}
}
