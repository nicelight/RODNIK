package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestRedParentOverlap(t *testing.T) {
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
		h := stageRoutes(db, t.TempDir())
		treeRequest(t, h, "mobile", "POST", "/api/tree", `{"name":"Далер"}`, 200)
		read := func() string { return treeRequest(t, h, "desktop", "GET", "/api/tree", "", 200) }
		before := read()
		var start struct{ Tree tree.FamilyTree }
		if err = json.Unmarshal([]byte(before), &start); err != nil {
			return err
		}
		child := start.Tree.PersonId
		body := fmt.Sprintf(`{"childId":%q,"name":"Гулнора"}`, child)
		const path = "/api/tree/parents"
		ctx, stop := context.WithTimeout(t.Context(), 10*time.Second)
		defer stop()
		gate, err := db.BeginTx(ctx, nil)
		if err != nil {
			return err
		}
		defer gate.Rollback()
		if _, err = gate.ExecContext(ctx, "LOCK TABLE parent_links IN SHARE MODE"); err != nil {
			return err
		}
		mobile := func(c context.Context, route, body string) <-chan *httptest.ResponseRecorder {
			done := make(chan *httptest.ResponseRecorder, 1)
			req := httptest.NewRequestWithContext(c, "POST", route, strings.NewReader(body))
			req.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: "mobile"})
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("X-Rodnik", "1")
			go func() { w := httptest.NewRecorder(); h.ServeHTTP(w, req); done <- w }()
			return done
		}
		wait := func(q string) {
			for {
				var waiting bool
				if err := db.QueryRowContext(ctx, "SELECT EXISTS (SELECT FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE $1)", "-- name: "+q+"%").Scan(&waiting); err != nil {
					t.Fatal(err)
				}
				if waiting {
					t.Log("waiting", q)
					return
				}
				time.Sleep(5 * time.Millisecond)
			}
		}
		c, cancel := context.WithCancel(ctx)
		defer cancel()
		adding := mobile(c, path, body)
		wait("CreateParentLink")
		leaving := mobile(ctx, "/api/access/logout", "")
		wait("SignOut")
		if read() != before {
			t.Fatal("desktop saw uncommitted changes")
		}
		cancel()
		added, out := <-adding, <-leaving
		if added.Code != 503 || added.Body.Len() != 0 || out.Code != 204 {
			t.Fatalf("unexpected statuses %d %d", added.Code, out.Code)
		}
		t.Log("canceled write", added.Code, "logout", out.Code)
		if err = gate.Rollback(); err != nil {
			return err
		}
		if treeRequest(t, h, "mobile", "POST", path, body, 401) != "" || read() != before {
			t.Fatal("stale session or partial state")
		}
		check := func(n int) {
			fresh, err := testpostgres.Open(dir)
			if err != nil {
				t.Fatal(err)
			}
			defer fresh.Close()
			var people int
			if err = fresh.QueryRow("SELECT count(*) FROM people").Scan(&people); err != nil || people != n {
				t.Fatal(people, err)
			}
			q := tree.New(fresh)
			cards, err := q.FamilyCards(ctx, start.Tree.TreeId)
			if err != nil || len(cards) != n {
				t.Fatal(cards, err)
			}
			links, err := q.FamilyLinks(ctx, start.Tree.TreeId)
			if err != nil || len(links) != n-1 {
				t.Fatal(links, err)
			}
			for _, card := range cards {
				if card.PersonID == child {
					if card.ID != start.Tree.Cards[0].Id || card.Name != "Далер" || card.Revision != 1 {
						t.Fatal(card)
					}
				} else if len(links) != 1 || links[0].ChildID != child || links[0].ParentID != card.PersonID || card.Name != "Гулнора" {
					t.Fatal(card, links)
				}
			}
			t.Log("fresh pgx + sqlc", people, len(cards), len(links))
		}
		check(1)
		treeRequest(t, h, "desktop", "POST", path, body, 200)
		check(2)
		read()
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(root); !os.IsNotExist(err) {
		t.Fatal("missing cleanup")
	}
	t.Log("disposable cluster removed")
}
