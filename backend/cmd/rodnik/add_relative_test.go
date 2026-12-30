package main

import (
	"encoding/json"
	"fmt"
	"reflect"
	"slices"
	"testing"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestAddRelativeFT001AC014(t *testing.T) {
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
		const path = "/api/tree/cards"
		read := func(key string) tree.FamilyTree {
			var result struct{ Tree tree.FamilyTree }
			if err := json.Unmarshal([]byte(treeRequest(t, h, key, "GET", "/api/tree", "", 200)), &result); err != nil {
				t.Fatal(err)
			}
			return result.Tree
		}
		treeRequest(t, h, "mobile", "POST", "/api/tree", `{"name":"Асия"}`, 200)
		owner := read("desktop")
		forTree := func(body string) string {
			return fmt.Sprintf(`{"treeId":%q,%s`, owner.TreeId, body[1:])
		}
		post := func(body string, status int) string {
			return treeRequest(t, h, "mobile", "POST", path, forTree(body), status)
		}
		add := func(body, name string, variants ...string) tree.FamilyCard {
			var saved struct {
				Card tree.FamilyCard
				Link *tree.ParentLink
			}
			raw := post(body, 200)
			snapshot := read("desktop")
			if err := json.Unmarshal([]byte(raw), &saved); err != nil {
				t.Fatal(err)
			}
			if saved.Card.Id == "" || saved.Card.PersonId == "" || saved.Card.Revision != 1 || saved.Card.Name != name ||
				!slices.Equal(saved.Card.Variants, variants) || saved.Card.Variants == nil ||
				!slices.ContainsFunc(snapshot.Cards, func(c tree.FamilyCard) bool { return reflect.DeepEqual(c, saved.Card) }) {
				t.Fatal("wrong saved card", saved.Card)
			}
			if (saved.Link == nil) != (len(snapshot.Links) == 0) ||
				saved.Link != nil && !slices.Contains(snapshot.Links, *saved.Link) {
				t.Fatal("wrong returned link")
			}
			return saved.Card
		}
		separate := add(`{"name":"Саид"}`, "Саид")
		middle := add(fmt.Sprintf(`{"childId":%q}`, separate.PersonId), "")
		grand := add(fmt.Sprintf(`{"childId":%q,"name":"Лола","variants":["Лоло","Lola"]}`, middle.PersonId), "Лола", "Лоло", "Lola")
		child := add(fmt.Sprintf(`{"parentId":%q}`, owner.PersonId), "")
		before := read("desktop")
		expected := []tree.ParentLink{{ParentId: middle.PersonId, ChildId: separate.PersonId, Certainty: "confirmed", Role: "primary"}, {ParentId: grand.PersonId, ChildId: middle.PersonId, Certainty: "confirmed", Role: "primary"}, {ParentId: owner.PersonId, ChildId: child.PersonId, Certainty: "confirmed", Role: "primary"}}
		if len(before.Links) != len(expected) || len(before.Cards) != 5 {
			t.Fatal("wrong family size")
		}
		for _, link := range expected {
			if !slices.Contains(before.Links, link) {
				t.Fatal("missing", link)
			}
		}
		treeRequest(t, h, "other", "POST", path, forTree(`{"name":"Лола"}`), 403)
		treeRequest(t, h, "other", "POST", "/api/tree", `{"name":"Самира"}`, 200)
		other := read("other")
		// A form opened in the first tree is submitted with the second family's cookie.
		stale := forTree(`{"name":"Саид","variants":["Саидҷон"]}`)
		if treeRequest(t, h, "other", "POST", path, stale, 403) != "" {
			t.Fatal("stale form exposed family data")
		}
		for _, bad := range []string{`{}`, `{"name":"Саид"}`, `{"treeId":"","name":"Саид"}`} {
			treeRequest(t, h, "other", "POST", path, bad, 400)
		}
		for _, bad := range []string{`{"name":" "}`, `{"variants":["Лола"]}`, `{"name":"A","variants":[" "]}`, `{"name":"A","childId":null}`, `{"name":"A","name":"B"}`, `{"name":"A","treeId":"b"}`, `{"parentId":"a","childId":"b"}`} {
			post(bad, 400)
		}
		request(t, h, "POST", path, forTree(`{"name":"А"}`), "", 403)
		for _, key := range []string{"parentId", "childId"} {
			if post(fmt.Sprintf(`{%q:%q}`, key, other.PersonId), 403) != "" {
				t.Fatal("leaked data")
			}
		}
		if _, err = db.Exec(`CREATE FUNCTION fail_link() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'abort'; END $$;
   CREATE TRIGGER abort_link BEFORE INSERT ON parent_links FOR EACH ROW EXECUTE FUNCTION fail_link()`); err != nil {
			return err
		}
		post(fmt.Sprintf(`{"childId":%q}`, middle.PersonId), 503)
		treeRequest(t, h, "mobile", "POST", "/api/access/logout", "", 204)
		post(`{"name":"Лола"}`, 401)
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		q := tree.New(fresh)
		cards, err := q.FamilyCards(t.Context(), owner.TreeId)
		if err != nil {
			return err
		}
		links, err := q.FamilyLinks(t.Context(), owner.TreeId)
		if err != nil {
			return err
		}
		var people int
		if err = fresh.QueryRow("SELECT count(*) FROM people").Scan(&people); err != nil {
			return err
		}
		t.Logf("after failures people=%d family cards=%+v links=%+v", people, cards, links)
		if people != 6 || len(cards) != 5 || len(links) != 3 || !reflect.DeepEqual(read("desktop"), before) || !reflect.DeepEqual(read("other"), other) {
			t.Fatal("partial changes")
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
