package main

import (
	"encoding/json"
	"os"
	"testing"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

// Test only in a disposable copy alongside start_tree_test.go.
func TestVerifierFounders(t *testing.T) {
	var path string
	err := testpostgres.WithCluster(func(dir string) error {
		path = dir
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
		const endpoint = "/api/tree"
		const body = `{"name":"Саид"}`
		exec := func(sql string, args ...any) {
			t.Helper()
			if _, err := db.Exec(sql, args...); err != nil {
				t.Fatal(err)
			}
		}
		counts := func(n int) {
			t.Helper()
			fresh, err := testpostgres.Open(dir)
			if err != nil {
				t.Fatal(err)
			}
			defer fresh.Close()
			for _, table := range []string{"family_trees", "people", "cards", "tree_memberships", "tree_bindings"} {
				var count int
				if err := fresh.QueryRow("SELECT count(*) FROM " + table).Scan(&count); err != nil || count != n {
					t.Fatalf("%s: got %d want %d (%v)", table, count, n, err)
				}
			}
			t.Logf("fresh pgx: %d each in all five tables", n)
		}
		exec("ALTER TABLE tree_bindings ADD CONSTRAINT stop_binding CHECK (false)")
		treeRequest(t, h, "mobile", "POST", endpoint, body, 503)
		counts(0)
		exec("ALTER TABLE tree_bindings DROP CONSTRAINT stop_binding")
		start := func(key string) tree.TreeStarted {
			var ids tree.TreeStarted
			if err := json.Unmarshal([]byte(treeRequest(t, h, key, "POST", endpoint, body, 200)), &ids); err != nil || ids.CardId == "" || ids.TreeId == "" {
				t.Fatalf("bad IDs %+v %v", ids, err)
			}
			return ids
		}
		a := start("mobile")
		if start("desktop") != a {
			t.Fatal("second device changed IDs")
		}
		deny := func(key, method, url, input string, status int) {
			if r := treeRequest(t, h, key, method, url, input, status); r != "" {
				t.Fatalf("expected empty denial, got %q", r)
			}
		}
		deny("other", "GET", endpoint+"?treeId="+a.TreeId, "", 403)
		deny("other", "POST", endpoint, `{"name":"Саид","cardId":"`+a.CardId+`"}`, 400)
		counts(1)
		b := start("other")
		if a.TreeId == b.TreeId || a.CardId == b.CardId {
			t.Fatal("namesakes merged")
		}
		deny("desktop", "GET", endpoint+"?treeId="+b.TreeId, "", 403)
		deny("other", "GET", endpoint+"?treeId="+a.TreeId, "", 403)
		treeRequest(t, h, "mobile", "POST", "/api/access/logout", "", 204)
		deny("mobile", "POST", endpoint, body, 401)
		deny("mobile", "GET", endpoint, "", 401)
		deny("", "GET", endpoint+"?treeId="+b.TreeId, "", 401)
		counts(2)
		exec("UPDATE cards SET variants=ARRAY['Said','Саъид'],revision=3 WHERE id=$1", a.CardId)
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		h = stageRoutes(fresh, t.TempDir())
		if start("desktop") != a {
			t.Fatal("repeat changed IDs")
		}
		read := func(key string, expect tree.TreeStarted, account int) string {
			var r struct{ Tree tree.FamilyTree }
			if err := json.Unmarshal([]byte(treeRequest(t, h, key, "GET", endpoint+"?treeId="+expect.TreeId, "", 200)), &r); err != nil {
				t.Fatal(err)
			}
			f := r.Tree
			var person string
			if err := fresh.QueryRow("SELECT person_id FROM tree_memberships JOIN tree_bindings USING (account_id,tree_id) WHERE account_id=$1 AND tree_id=$2", account, expect.TreeId).Scan(&person); err != nil {
				t.Fatal(err)
			}
			cards, err := tree.New(fresh).FamilyCards(t.Context(), expect.TreeId)
			if err != nil || len(cards) != 1 || cards[0].ID != expect.CardId || cards[0].PersonID != person || cards[0].Name != "Саид" {
				t.Fatalf("sqlc mismatch %v %v", cards, err)
			}
			if f.TreeId != expect.TreeId || f.PersonId != person || len(f.Cards) != 1 || f.Cards[0].Id != expect.CardId || f.Cards[0].PersonId != person || f.Cards[0].Name != "Саид" {
				t.Fatal("HTTP mismatch")
			}
			c := f.Cards[0]
			if account == 1 && (c.Revision != 3 || len(c.Variants) != 2 || c.Variants[0] != "Said" || c.Variants[1] != "Саъид") {
				t.Fatal("first card overwritten")
			}
			if account == 2 && (c.Revision != 1 || len(c.Variants) != 0) {
				t.Fatal("second card mixed")
			}
			return person
		}
		if read("desktop", a, 1) == read("other", b, 2) {
			t.Fatal("person merged")
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(path); !os.IsNotExist(err) {
		t.Fatal("cluster not cleaned")
	}
	t.Log("disposable cluster removed")
}
