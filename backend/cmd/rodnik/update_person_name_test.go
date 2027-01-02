package main

import (
	"net/http"
	"net/http/httptest"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestPersonNameFT001AC002(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.UpTo(db, "../../migrations", 4); err != nil {
			return err
		}
		if err = seedSessions(db); err != nil {
			return err
		}
		exec := func(query string) {
			t.Helper()
			if _, err := db.Exec(query); err != nil {
				t.Fatal(err)
			}
		}
		exec(`BEGIN;
 INSERT INTO family_trees VALUES ('home'),('away');
 INSERT INTO people VALUES ('author'),('middle'),('grand'),('other'),('child'),('parent');
 INSERT INTO cards(id,tree_id,person_id,name) SELECT 'c-'||id,CASE WHEN id='other' THEN 'away' ELSE 'home' END,id,CASE WHEN id='middle' THEN '' ELSE id END FROM people;
 INSERT INTO parent_links VALUES ('home','grand','middle'),('home','middle','author'),('home','parent','child');
 INSERT INTO tree_memberships VALUES (1,'home'),(2,'away');
 INSERT INTO tree_bindings VALUES(1,'home','author'),(2,'away','other');
 COMMIT;`)
		snapshot := func() string {
			t.Helper()
			var data string
			if err := db.QueryRow(`SELECT json_build_array(
 (SELECT json_agg(c ORDER BY id) FROM (SELECT id,tree_id,person_id,name,variants,revision FROM cards)c),
 (SELECT json_agg(l ORDER BY parent_id,child_id) FROM (SELECT tree_id,parent_id,child_id FROM parent_links) l),
 (SELECT json_agg(b ORDER BY account_id) FROM tree_bindings b),
 (SELECT json_agg(m ORDER BY account_id) FROM tree_memberships m))::text`).Scan(&data); err != nil {
				t.Fatal(err)
			}
			return data
		}
		before := snapshot()
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		if snapshot() != before {
			t.Fatal("migration changed family")
		}
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		q := tree.New(fresh)
		links, err := q.FamilyLinks(t.Context(), "home")
		if err != nil || len(links) != 3 {
			t.Fatal(links, err)
		}
		check := func(revision int32, name, variants string) {
			t.Helper()
			saved, err := q.FamilyLinks(t.Context(), "home")
			if err != nil || !reflect.DeepEqual(saved, links) {
				t.Fatal(saved, err)
			}
			cards, err := q.FamilyCards(t.Context(), "home")
			if err != nil || len(cards) != 5 {
				t.Fatal(cards, err)
			}
			var count int32
			if err = fresh.QueryRow("SELECT count(DISTINCT revision) FROM card_change_history").Scan(&count); err != nil || count != revision-1 {
				t.Fatal(count, err)
			}
			for _, c := range cards {
				if c.ID == "c-middle" && c.PersonID == "middle" && c.Revision == revision && c.Name == name && string(c.Variants) == variants {
					t.Logf("card=%s person=%s revision=%d name=%s variants=%s links=%v history=%d", c.ID, c.PersonID, c.Revision, c.Name, c.Variants, saved, count)
					return
				}
			}
			t.Fatal(cards)
		}
		check(1, "", "[]")
		h := stageRoutes(db, t.TempDir())
		const path = "/api/tree/cards/c-middle"
		const body = `{"revision":1,"name":"Зуҳро","variants":["Zuhro","Зуҳроҷон"]}`
		treeRequest(t, h, "", "PATCH", path, body, 401)
		for _, bad := range []string{`{"revision":1}`, `{"revision":1,"variants":[null]}`, `{"revision":1,"name":" "}`, `{"revision":1,"name":"A","personId":"author"}`} {
			treeRequest(t, h, "mobile", "PATCH", path, bad, 400)
		}
		if got := treeRequest(t, h, "mobile", "PATCH", path, body, 200); strings.TrimSpace(got) != `{"revision":2}` {
			t.Fatal(got)
		}
		const variants = `["Zuhro","Зуҳроҷон"]`
		check(2, "Зуҳро", variants)
		var recorded bool
		if err = fresh.QueryRow(`SELECT EXISTS(SELECT 1 FROM card_change_history WHERE card_id='c-middle' AND revision=2
 AND changed_at IS NOT NULL AND author_id='author' AND field_id='name' AND old_value='""'::jsonb AND new_value='"Зуҳро"'::jsonb)
 AND EXISTS(SELECT 1 FROM card_change_history WHERE card_id='c-middle' AND revision=2 AND changed_at IS NOT NULL AND author_id='author' AND field_id='variants' AND old_value='[]'::jsonb AND new_value='["Zuhro","Зуҳроҷон"]'::jsonb)`).Scan(&recorded); err != nil || !recorded {
			t.Fatal(err, recorded)
		}
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		check(2, "Зуҳро", variants)
		exec(`INSERT INTO accounts(telegram_id,last_heartbeat_at) VALUES(8333,now());
 INSERT INTO tree_memberships VALUES (3,'home');
 INSERT INTO tree_bindings VALUES(3,'home','grand');`)
		exec(`INSERT INTO accounts(telegram_id) VALUES(8444);
 INSERT INTO tree_memberships VALUES (4,'home');
 INSERT INTO tree_bindings VALUES (4,'home','parent');
 UPDATE cards SET birth_date=jsonb_build_object('precision','day','value',to_char(current_date-interval '13 years','YYYY-MM-DD')) WHERE person_id='child'`)
		before = snapshot()
		const next = `{"revision":2,"name":"Лола"}`
		if got := treeRequest(t, h, "desktop", "PATCH", path, next, 403); strings.TrimSpace(got) != `{"code":"approval_required"}` {
			t.Fatal(got)
		}
		treeRequest(t, h, "desktop", "PATCH", path, body, 409)
		if got := treeRequest(t, h, "other", "PATCH", path, body, 403); got != "" {
			t.Fatal(got)
		}
		for _, id := range []string{"child", "grand", "parent", "other"} {
			if got := treeRequest(t, h, "mobile", "PATCH", "/api/tree/cards/c-"+id, body, 403); got != "" {
				t.Fatal(got)
			}
		}
		if snapshot() != before {
			t.Fatal("denied write")
		}
		check(2, "Зуҳро", variants)
		exec(`UPDATE accounts SET last_heartbeat_at=now()-interval '61 days' WHERE id=3;
 CREATE FUNCTION fail_history() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'abort'; END $$;
 CREATE TRIGGER abort_history BEFORE INSERT ON card_change_history FOR EACH ROW EXECUTE FUNCTION fail_history()`)
		treeRequest(t, h, "desktop", "PATCH", path, next, 503)
		if snapshot() != before {
			t.Fatal("rollback failed")
		}
		check(2, "Зуҳро", variants)
		exec("DROP TRIGGER abort_history ON card_change_history")
		results := make(chan int, 2)
		for _, key := range []string{"mobile", "desktop"} {
			go func() {
				r := httptest.NewRequest("PATCH", path, strings.NewReader(next))
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
				r.Header.Set("Content-Type", "application/json")
				r.Header.Set("X-Rodnik", "1")
				w := httptest.NewRecorder()
				h.ServeHTTP(w, r)
				results <- w.Code
			}()
		}
		statuses := []int{<-results, <-results}
		slices.Sort(statuses)
		t.Log("race", statuses)
		if !slices.Equal(statuses, []int{200, 409}) {
			t.Fatal(statuses)
		}
		check(3, "Лола", variants)
		treeRequest(t, h, "desktop", "PATCH", path, `{"revision":3,"variants":[]}`, 200)
		check(4, "Лола", "[]")
		exec(`INSERT INTO parent_links VALUES ('home','author','child')`)
		treeRequest(t, h, "mobile", "PATCH", "/api/tree/cards/c-child", body, 200)
		treeRequest(t, h, "desktop", "PATCH", "/api/tree/cards/c-author", body, 200)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
