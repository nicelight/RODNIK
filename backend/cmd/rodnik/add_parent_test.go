package main

import (
	"encoding/json"
	"fmt"
	"reflect"
	"testing"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestAddParentFT001AC001(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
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
		read := func(key string) tree.FamilyTree {
			var result struct{ Tree tree.FamilyTree }
			if err := json.Unmarshal([]byte(treeRequest(t, h, key, "GET", "/api/tree", "", 200)), &result); err != nil {
				t.Fatal(err)
			}
			return result.Tree
		}
		treeRequest(t, h, "mobile", "POST", "/api/tree", `{"name":"Зуҳро"}`, 200)
		owner := read("mobile")
		const path = "/api/tree/parents"
		body := fmt.Sprintf(`{"name":"Лола","childId":%q}`, owner.PersonId)

		treeRequest(t, h, "other", "POST", path, body, 403)
		treeRequest(t, h, "other", "POST", "/api/tree", `{"name":"Саид"}`, 200)
		other := read("other")
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		q := tree.New(fresh)
		check := func(want tree.FamilyTree) {
			t.Helper()
			var people, cards, links int
			if err := fresh.QueryRow("SELECT (SELECT count(*) FROM people),(SELECT count(*) FROM cards),(SELECT count(*) FROM parent_links)").Scan(&people, &cards, &links); err != nil {
				t.Fatal(err)
			}
			if people != len(want.Cards)+1 || cards != people || links != len(want.Links) {
				t.Fatalf("unexpected counts %d/%d/%d", people, cards, links)
			}
			if !reflect.DeepEqual(read("desktop"), want) || !reflect.DeepEqual(read("other"), other) {
				t.Fatal("unexpected family data")
			}
			t.Logf("database people=%d cards=%d links=%d", people, cards, links)
		}
		request(t, h, "POST", path, body, "", 403)
		request(t, h, "POST", path, body, "0", 403)
		treeRequest(t, h, "", "POST", path, body, 401)
		for _, bad := range []string{`{}`, `{"name":"Лола"}`, `{"name":" ","childId":"a"}`, `{"childId":null,"name":"Лола"}`, `{"name":"A","childId":"a","childId":"b"}`, body + body, body[:len(body)-1] + `,"accountId":2}`} {
			treeRequest(t, h, "mobile", "POST", path, bad, 400)
		}
		forged := fmt.Sprintf(`{"childId":%q,"name":"Лола"}`, other.PersonId)
		if treeRequest(t, h, "mobile", "POST", path, forged, 403) != "" || treeRequest(t, h, "other", "POST", path, body, 403) != "" {
			t.Fatal("denial leaked data")
		}
		check(owner)
		if _, err := db.Exec(`CREATE FUNCTION fail_link() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'abort'; END $$;
          CREATE TRIGGER abort_link BEFORE INSERT ON parent_links FOR EACH ROW EXECUTE FUNCTION fail_link()`); err != nil {
			return err
		}
		treeRequest(t, h, "mobile", "POST", path, body, 503)
		check(owner)
		if _, err := db.Exec("DROP TRIGGER abort_link ON parent_links"); err != nil {
			return err
		}
		var saved tree.ParentAdded
		if err := json.Unmarshal([]byte(treeRequest(t, h, "mobile", "POST", path, body, 200)), &saved); err != nil {
			return err
		}
		if saved.Card.Name != "Лола" || saved.Card.Id == "" || saved.Card.PersonId == owner.PersonId || saved.Link.ParentId != saved.Card.PersonId || saved.Link.ChildId != owner.PersonId {
			t.Fatal("wrong parent or direction", saved)
		}
		links, err := q.FamilyLinks(t.Context(), owner.TreeId)
		if err != nil || len(links) != 1 || links[0].ChildID != owner.PersonId || links[0].ParentID != saved.Card.PersonId {
			t.Fatal("database link", links, err)
		}
		owner.Cards = append(owner.Cards, saved.Card)
		if owner.Cards[0].Id > owner.Cards[1].Id {
			owner.Cards[0], owner.Cards[1] = owner.Cards[1], owner.Cards[0]
		}
		owner.Links = append(owner.Links, saved.Link)
		check(owner)
		treeRequest(t, h, "mobile", "POST", "/api/access/logout", "", 204)
		treeRequest(t, h, "mobile", "POST", path, body, 401)
		check(owner)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
