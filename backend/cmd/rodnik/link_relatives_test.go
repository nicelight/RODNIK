package main

import (
	"encoding/json"
	"reflect"
	"testing"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestLinkRelativesFT001AC003(t *testing.T) {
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
		_, err = db.Exec(`
 INSERT INTO family_trees VALUES ('home'),('away');
 INSERT INTO people VALUES ('owner'),('a'),('b'),('other');
 INSERT INTO cards(id,tree_id,person_id,name,variants) VALUES
 ('me','home','owner','Лола','{}'),
 ('one','home','a','Ҷамшед','{Джамшед}'),
 ('two','home','b','Саида','{}'),
 ('foreign','away','other','Ҷамшед','{Джамшед}');
 INSERT INTO parent_links VALUES ('home','b','owner');
 INSERT INTO tree_memberships VALUES (1,'home'),(2,'away');
 INSERT INTO tree_bindings VALUES(1,'home','owner'),(2,'away','other');`)
		if err != nil {
			return err
		}
		type graph struct {
			People     string
			Cards      []tree.FamilyCardsRow
			Home, Away []tree.FamilyLinksRow
		}
		snapshot := func() (g graph) {
			fresh, err := testpostgres.Open(dir)
			if err != nil {
				t.Fatal(err)
			}
			defer fresh.Close()
			if err = fresh.QueryRow("SELECT json_agg(id ORDER BY id) FROM people").Scan(&g.People); err != nil {
				t.Fatal(err)
			}
			q := tree.New(fresh)
			for _, id := range []string{"home", "away"} {
				rows, err := q.FamilyCards(t.Context(), id)
				if err != nil {
					t.Fatal(err)
				}
				g.Cards = append(g.Cards, rows...)
			}
			if g.Home, err = q.FamilyLinks(t.Context(), "home"); err != nil {
				t.Fatal(err)
			}
			if g.Away, err = q.FamilyLinks(t.Context(), "away"); err != nil {
				t.Fatal(err)
			}
			return
		}
		want := snapshot()
		h := stageRoutes(db, t.TempDir())
		const path = "/api/tree/links"
		const body = `{"treeId":"home","parentId":"a","childId":"owner"}`
		check := func(key, input string, status int) {
			t.Helper()
			response := treeRequest(t, h, key, "POST", path, input, status)
			if status == 200 {
				var got tree.ParentLink
				if json.Unmarshal([]byte(response), &got) != nil || got != (tree.ParentLink{ParentId: "a", ChildId: "owner", Certainty: "confirmed", Role: "primary"}) {
					t.Errorf("link: %s", response)
				}
			} else if response != "" {
				t.Errorf("denial: %q", response)
			}
			if got := snapshot(); !reflect.DeepEqual(got, want) {
				t.Errorf("graph: %+v, want %+v", got, want)
			}
		}
		check("", body, 401)
		check("other", body, 403)
		check("mobile", `{"treeId":"away","parentId":"a","childId":"owner"}`, 403)
		check("mobile", `{"treeId":"home","parentId":"other","childId":"owner"}`, 403)
		check("mobile", `{"treeId":"home","parentId":"a","childId":"other"}`, 403)
		check("mobile", `{"treeId":"home","parentId":"a","childId":"a"}`, 400)
		check("mobile", `{"treeId":"home","childId":"a"}`, 400)
		t.Logf("before: %+v", want)
		want.Home = append([]tree.FamilyLinksRow{{ParentID: "a", ChildID: "owner", Certainty: "confirmed", Role: "primary"}}, want.Home...)
		check("mobile", body, 200)
		check("desktop", body, 200)
		treeRequest(t, h, "mobile", "POST", "/api/access/logout", "", 204)
		check("mobile", body, 401)
		t.Logf("after: %+v", snapshot())
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
