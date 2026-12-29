package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestRedTreeOverlap(t *testing.T) {
	t.Setenv("TELEGRAM_CLIENT_ID", "")
	var root string
	err := testpostgres.WithCluster(func(dir string) error {
		root = dir
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		if err = seedSessions(db); err != nil {
			return err
		}
		gate, err := db.Begin()
		if err != nil {
			return err
		}
		defer gate.Rollback()
		if _, err = gate.Exec("LOCK TABLE tree_bindings IN SHARE MODE"); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		ctx, stop := context.WithTimeout(t.Context(), 10*time.Second)
		defer stop()
		post := func(ctx context.Context, k, name string) <-chan *httptest.ResponseRecorder {
			done := make(chan *httptest.ResponseRecorder, 1)
			r := httptest.NewRequestWithContext(ctx, "POST", "/api/tree", strings.NewReader(`{"name":"`+name+`"}`))
			r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: k})
			r.Header.Set("Content-Type", "application/json")
			r.Header.Set("X-Rodnik", "1")
			go func() {
				w := httptest.NewRecorder()
				h.ServeHTTP(w, r)
				done <- w
			}()
			return done
		}
		waitFor := func(q string) {
			for {
				var waiting bool
				err := db.QueryRowContext(ctx, "SELECT EXISTS (SELECT FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE $1)", "-- name: "+q+"%").Scan(&waiting)
				if err != nil {
					t.Fatal(err)
				}
				if waiting {
					t.Log("waiting:", q)
					return
				}
				time.Sleep(5 * time.Millisecond)
			}
		}
		phoneCtx, cancel := context.WithCancel(ctx)
		defer cancel()
		mobile := post(phoneCtx, "mobile", "Анна")
		waitFor("BindPerson")
		desktop := post(ctx, "desktop", "Зарина")
		waitFor("LockFounder")
		if strings.TrimSpace(treeRequest(t, h, "desktop", "GET", "/api/tree", "", 200)) != `{"tree":null}` {
			t.Fatal("partial read")
		}
		cancel()
		failed := <-mobile
		if failed.Code != 503 || failed.Body.Len() != 0 {
			t.Fatalf("cancel %d %s", failed.Code, failed.Body)
		}
		t.Log("first POST canceled before commit, status", failed.Code)
		waitFor("BindPerson")
		if err = gate.Rollback(); err != nil {
			return err
		}
		ok := <-desktop
		var ids tree.TreeStarted
		if ok.Code != 200 || json.Unmarshal(ok.Body.Bytes(), &ids) != nil || ids.CardId == "" || ids.TreeId == "" {
			t.Fatalf("retry %d %s", ok.Code, ok.Body)
		}
		t.Log("second POST", ok.Code, ids)
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		for _, table := range []string{"people", "cards", "family_trees", "tree_memberships", "tree_bindings"} {
			var n int
			if err = fresh.QueryRow("SELECT count(*) FROM " + table).Scan(&n); err != nil || n != 1 {
				t.Fatalf("%s: %d %v", table, n, err)
			}
		}
		cards, err := tree.New(fresh).FamilyCards(ctx, ids.TreeId)
		if err != nil || len(cards) != 1 || cards[0].ID != ids.CardId || cards[0].Name != "Зарина" {
			t.Fatalf("%v %v", cards, err)
		}
		t.Log("fresh pgx: 1 row per table, sqlc: only second name")
		h = stageRoutes(fresh, t.TempDir())
		if treeRequest(t, h, "mobile", "POST", "/api/tree", `{"name":"Анна"}`, 200) != ok.Body.String() {
			t.Fatal("stale retry changed IDs")
		}
		var got struct{ Tree tree.FamilyTree }
		body := treeRequest(t, h, "mobile", "GET", "/api/tree", "", 200)
		if json.Unmarshal([]byte(body), &got) != nil || got.Tree.PersonId != cards[0].PersonID || len(got.Tree.Cards) != 1 || got.Tree.Cards[0].Name != "Зарина" {
			t.Fatal("stale retry changed owner")
		}
		if treeRequest(t, h, "other", "GET", "/api/tree?treeId="+ids.TreeId, "", 403) != "" {
			t.Fatal("nonempty refusal")
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(root); !os.IsNotExist(err) {
		t.Fatal("missing cleanup")
	}
	t.Log("disposable cluster removed")
}
