package main

import (
	"encoding/json"
	"net/url"
	"reflect"
	"strings"
	"testing"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestFindRelativeFT001AC016(t *testing.T) {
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
 ('one','home','a','Ҷамшед','{Джамшед,Ҷамшед}'),
 ('two','home','b','Ҷамшед','{}'),
 ('foreign','away','other','Ҷамшед','{Джамшед,Чужой}');
 INSERT INTO tree_memberships VALUES (1,'home'),(2,'away');
 INSERT INTO tree_bindings VALUES(1,'home','owner'),(2,'away','other');`)
		if err != nil {
			return err
		}
		snapshot := func() []tree.FamilyCardsRow {
			fresh, err := testpostgres.Open(dir)
			if err != nil {
				t.Fatal(err)
			}
			defer fresh.Close()
			var cards []tree.FamilyCardsRow
			for _, id := range []string{"home", "away"} {
				rows, err := tree.New(fresh).FamilyCards(t.Context(), id)
				if err != nil {
					t.Fatal(err)
				}
				cards = append(cards, rows...)
			}
			return cards
		}
		before := snapshot()
		h := stageRoutes(db, t.TempDir())
		const path = "/api/tree/search?treeId=home&name="
		one := tree.FamilyCard{Id: "one", PersonId: "a", Name: "Ҷамшед", Variants: []string{"Джамшед", "Ҷамшед"}, Revision: 1}
		two := tree.FamilyCard{Id: "two", PersonId: "b", Name: "Ҷамшед", Variants: []string{}, Revision: 1}
		for _, probe := range []struct {
			name string
			want []tree.FamilyCard
		}{
			{"Ҷамшед", []tree.FamilyCard{one, two}}, {"Джамшед", []tree.FamilyCard{one}}, {"Чужой", []tree.FamilyCard{}}, {"%", []tree.FamilyCard{}},
		} {
			body := treeRequest(t, h, "mobile", "GET", path+url.QueryEscape(probe.name), "", 200)
			var got []tree.FamilyCard
			if json.Unmarshal([]byte(body), &got) != nil || !reflect.DeepEqual(got, probe.want) {
				t.Errorf("%s: got %s want %+v", probe.name, body, probe.want)
			}
		}
		query := path + url.QueryEscape("Джамшед")
		deny := func(key, query string, status int) {
			t.Helper()
			if body := treeRequest(t, h, key, "GET", query, "", status); body != "" {
				t.Errorf("expected empty denial, got %q", body)
			}
		}
		deny("mobile", strings.Replace(query, "home", "away", 1), 403)
		deny("other", query, 403)
		deny("mobile", query+"&treeId=away", 400)
		deny("mobile", path+"%20", 400)
		deny("", query, 401)
		treeRequest(t, h, "mobile", "POST", "/api/access/logout", "", 204)
		deny("mobile", query, 401)
		if !reflect.DeepEqual(before, snapshot()) {
			t.Fatal("cards changed")
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
