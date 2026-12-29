package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestVerifyFirstParent(t *testing.T) {
	var socket string
	err := testpostgres.WithCluster(func(dir string) error {
		socket = dir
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
		const name = "Маърифат"
		for _, session := range []string{"mobile", "other"} {
			treeRequest(t, h, session, "POST", "/api/tree", `{"name":"Маърифат"}`, 200)
		}
		read := func(session string) tree.FamilyTree {
			var result struct{ Tree tree.FamilyTree }
			if err := json.Unmarshal([]byte(treeRequest(t, h, session, "GET", "/api/tree", "", 200)), &result); err != nil {
				t.Fatal(err)
			}
			return result.Tree
		}
		owner, other := read("mobile"), read("other")
		const path = "/api/tree/parents"
		body := fmt.Sprintf(`{"childId":%q,"name":"Маърифат"}`, owner.PersonId)
		snapshot := func() string {
			fresh, e := testpostgres.Open(dir)
			if e != nil {
				t.Fatal(e)
			}
			defer fresh.Close()
			var all string
			if e := fresh.QueryRow(`SELECT jsonb_build_array(
				(SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM people p),
				(SELECT jsonb_agg(to_jsonb(c) ORDER BY id) FROM cards c),
				(SELECT jsonb_agg(to_jsonb(l) ORDER BY parent_id) FROM parent_links l),
				(SELECT jsonb_agg(to_jsonb(m) ORDER BY account_id) FROM tree_memberships m),
				(SELECT jsonb_agg(to_jsonb(b) ORDER BY account_id) FROM tree_bindings b))::text`).Scan(&all); e != nil {
				t.Fatal(e)
			}
			return all
		}
		before := snapshot()
		for _, header := range []string{"", "0"} {
			r := httptest.NewRequest("POST", path, strings.NewReader(body))
			r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: "mobile"})
			r.Header.Set("Content-Type", "application/json")
			if header != "" {
				r.Header.Set("X-Rodnik", header)
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != 403 || w.Body.Len() != 0 || snapshot() != before {
				t.Fatal("missing or invalid X-Rodnik accepted")
			}
			t.Logf("valid session X-Rodnik=%q -> empty 403, unchanged", header)
		}
		if treeRequest(t, h, "other", "POST", path, body, 403) != "" || snapshot() != before {
			t.Fatal("cross-family mutation")
		}
		if _, err := db.Exec(`CREATE FUNCTION fail_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'stop on commit'; END $$;
			CREATE CONSTRAINT TRIGGER fail_on_commit AFTER INSERT ON parent_links DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail_commit()`); err != nil {
			return err
		}
		if treeRequest(t, h, "mobile", "POST", path, body, 503) != "" || snapshot() != before {
			t.Fatal("commit failure changed family state")
		}
		t.Log("cross-family denial and deferred commit failure preserved all five tables")
		if _, err := db.Exec("DROP TRIGGER fail_on_commit ON parent_links"); err != nil {
			return err
		}
		var saved tree.ParentAdded
		if err := json.Unmarshal([]byte(treeRequest(t, h, "mobile", "POST", path, body, 200)), &saved); err != nil {
			return err
		}
		after := snapshot()
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		if after == before || snapshot() != after {
			t.Fatal("reapplying migrations changed result")
		}
		desktop := read("desktop")
		if desktop.TreeId != owner.TreeId || desktop.PersonId != owner.PersonId || len(desktop.Cards) != 2 || len(desktop.Links) != 1 || desktop.Links[0] != saved.Link || saved.Link.ChildId != owner.PersonId || saved.Link.ParentId != saved.Card.PersonId || saved.Card.PersonId == owner.PersonId || saved.Card.Id == owner.Cards[0].Id || saved.Card.Name != name {
			t.Fatal("identity or direction changed")
		}
		if treeRequest(t, h, "desktop", "POST", path, fmt.Sprintf(`{"childId":%q,"name":"Маърифат"}`, saved.Card.PersonId), 403) != "" || snapshot() != after {
			t.Fatal("unbound child accepted")
		}
		if treeRequest(t, h, "desktop", "GET", "/api/tree?treeId="+other.TreeId, "", 403) != "" {
			t.Fatal("cross-family disclosure")
		}
		fresh, e := testpostgres.Open(dir)
		if e != nil {
			return e
		}
		defer fresh.Close()
		q := tree.New(fresh)
		links, e := q.FamilyLinks(t.Context(), owner.TreeId)
		if e != nil || len(links) != 1 || links[0].ParentID != saved.Card.PersonId || links[0].ChildID != owner.PersonId {
			t.Fatal("sqlc links", links, e)
		}
		t.Log("same spelling, different IDs, rights after reopen and sqlc link verified")
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(socket); !os.IsNotExist(err) {
		t.Fatal("cluster left behind")
	}
	t.Log("disposable cluster removed")
}
