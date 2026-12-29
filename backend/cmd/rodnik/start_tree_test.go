package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func seedSessions(db *sql.DB) error {
	_, err := db.Exec(`INSERT INTO accounts(telegram_id) VALUES(8111),(8222);
 INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),now() FROM accounts;
 INSERT INTO account_sessions SELECT sha256(k::bytea),account_id,channel,device_hash,now(),now()+interval '1 day',null
 FROM account_devices JOIN (VALUES(1,'mobile'),(1,'desktop'),(2,'other')) AS fixture(id,k) ON account_id=id;`)
	return err
}

func treeRequest(t *testing.T, h http.Handler, key, method, path, body string, status int) string {
	t.Helper()
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	if key != "" {
		r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
	}
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("X-Rodnik", "1")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	t.Logf("%s %s → %d %s", method, path, w.Code, w.Body)
	if w.Code != status {
		t.Errorf("wanted %d", status)
	}
	return w.Body.String()
}

func TestStartTreeFT001AC013(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.UpTo(db, "../../migrations", 1); err != nil {
			return err
		}
		if err = seedSessions(db); err != nil {
			return err
		}
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		checkStart(t, db, h, dir)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

func checkStart(t *testing.T, db *sql.DB, h http.Handler, dir string) {
	const path = "/api/tree"
	const body = `{"name":"Зуҳро"}`
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.Exec(query, args...); err != nil {
			t.Fatal(err)
		}
	}
	counts := func(want int) {
		t.Helper()
		for _, table := range []string{"family_trees", "people", "cards", "tree_memberships", "tree_bindings"} {
			var n int
			if err := db.QueryRow("SELECT count(*) FROM " + table).Scan(&n); err != nil || n != want {
				t.Fatalf("%s: count=%d, want %d: %v", table, n, want, err)
			}
		}
		t.Logf("trees, people, cards, memberships and bindings: %d each", want)
	}
	if strings.TrimSpace(treeRequest(t, h, "mobile", "GET", path, "", 200)) != `{"tree":null}` {
		t.Fatal("expected empty tree")
	}
	for _, bad := range []string{`{"name":"  "}`, `{"name":null}`, `{"name":"A","name":"B"}`, `{"name":"A","personId":"foreign"}`, body + body} {
		treeRequest(t, h, "mobile", "POST", path, bad, 400)
	}
	request(t, h, "POST", path, body, "", 403)
	request(t, h, "POST", path, body, "0", 403)
	treeRequest(t, h, "", "POST", path, body, 401)
	treeRequest(t, h, "", "GET", path, "", 401)
	exec(`CREATE FUNCTION reject_binding() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'abort'; END $$;
 CREATE CONSTRAINT TRIGGER abort_binding AFTER INSERT ON tree_bindings DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reject_binding()`)
	treeRequest(t, h, "mobile", "POST", path, body, 503)
	counts(0)
	exec("DROP TRIGGER abort_binding ON tree_bindings")
	var wg sync.WaitGroup
	var results [2]string
	for i, key := range []string{"mobile", "desktop"} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i] = treeRequest(t, h, key, "POST", path, body, 200)
		}()
	}
	wg.Wait()
	if results[0] != results[1] {
		t.Fatal("concurrent starts returned different cards")
	}
	var saved tree.TreeStarted
	if err := json.Unmarshal([]byte(results[0]), &saved); err != nil || saved.CardId == "" || saved.TreeId == "" {
		t.Fatal("missing IDs", err)
	}
	if err := migrateStage(db, "../../migrations"); err != nil {
		t.Fatal(err)
	}
	counts(1)
	fresh, err := testpostgres.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer fresh.Close()
	h = stageRoutes(fresh, t.TempDir())
	if treeRequest(t, h, "desktop", "POST", path, `{"name":"Другое"}`, 200) != results[0] {
		t.Fatal("repeat changed IDs")
	}
	var got struct{ Tree tree.FamilyTree }
	read := func() {
		t.Helper()
		if err := json.Unmarshal([]byte(treeRequest(t, h, "desktop", "GET", path, "", 200)), &got); err != nil {
			t.Fatal(err)
		}
	}
	read()
	f := got.Tree
	if f.TreeId != saved.TreeId || len(f.Cards) != 1 || f.Cards[0].Id != saved.CardId || f.Cards[0].PersonId != f.PersonId || f.Cards[0].Name != "Зуҳро" || f.Cards[0].Revision != 1 || f.Cards[0].Variants == nil || f.Links == nil || f.Marriages == nil {
		t.Fatal("invalid owner", f)
	}
	counts(1)
	treeRequest(t, h, "other", "POST", path, `{"name":"Лола"}`, 200)
	if treeRequest(t, h, "other", "GET", path+"?treeId="+saved.TreeId, "", 403) != "" {
		t.Fatal("foreign data disclosed")
	}
	if strings.Contains(treeRequest(t, h, "other", "GET", path, "", 200), "Зуҳро") {
		t.Fatal("mixed families")
	}
	exec(`INSERT INTO people(id) VALUES('p2'),('p3'),('p4')`)
	exec(`INSERT INTO cards(tree_id,person_id) SELECT $1,id FROM people WHERE id LIKE 'p%'`, f.TreeId)
	exec(`INSERT INTO parent_links VALUES($1,'p2',$2)`, f.TreeId, f.PersonId)
	for _, p := range []string{"p2", "p3", "p4"} {
		exec(`INSERT INTO marriages(tree_id,first_id,second_id,active) VALUES($1,$2,$3,$4)`, f.TreeId, f.PersonId, p, p != "p4")
	}
	read()
	active := 0
	for _, m := range got.Tree.Marriages {
		if m.Active {
			active++
		}
	}
	if len(got.Tree.Cards) != 4 || len(got.Tree.Links) != 1 || got.Tree.Links[0].ParentId != "p2" || got.Tree.Links[0].ChildId != f.PersonId || active != 2 || len(got.Tree.Marriages) != 3 {
		t.Fatal("missing relationship roles or statuses", got)
	}
	treeRequest(t, h, "desktop", "POST", "/api/access/logout", "", 204)
	treeRequest(t, h, "desktop", "GET", path, "", 401)
}
