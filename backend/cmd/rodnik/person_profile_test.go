package main

import (
	"encoding/json"
	"rodnik/internal/testpostgres"
	"testing"
)

func TestPersonProfileFT005AC001(t *testing.T) {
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
		if _, err = db.Exec(`
INSERT INTO family_trees VALUES ('home'),('away');
INSERT INTO people VALUES ('ali'),('jam'),('stranger');
INSERT INTO cards(id,tree_id,person_id,name,gender,birth_date) VALUES
 ('a','home','ali','Али',NULL,NULL),('j','home','jam','Ҷамшед','male','{"precision":"day","value":"1990-02-03"}'),
 ('s','away','stranger','ЧУЖОЕ',NULL,NULL);
INSERT INTO tree_memberships VALUES(1,'home'),(2,'home');
INSERT INTO tree_bindings VALUES(1,'home','ali'),(2,'home','jam');
`); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		const path = "/api/tree/cards/j"
		const scoped = path + "?treeId=home&viewerPersonId=ali"
		type card struct {
			Id, PersonId, Name string
			Variants           []string
			Revision           int
		}
		type profile struct {
			Card      card
			Gender    string
			BirthDate struct{ Precision, Value string }
		}
		var p profile
		body := treeRequest(t, h, "mobile", "GET", scoped, "", 200)
		if err := json.Unmarshal([]byte(body), &p); err != nil || p.Card.Id != "j" || p.Card.PersonId != "jam" || p.Card.Name != "Ҷамшед" || p.Card.Revision != 1 || p.Gender != "male" || p.BirthDate.Precision != "day" || p.BirthDate.Value != "1990-02-03" {
			t.Fatalf("profile %s: %v", body, err)
		}
		for _, route := range []string{path + "?treeId=away&viewerPersonId=ali", "/api/tree/cards/s?treeId=home&viewerPersonId=ali", "/api/tree/cards/missing?treeId=home&viewerPersonId=ali"} {
			if body := treeRequest(t, h, "mobile", "GET", route, "", 403); body != "" {
				t.Fatal(body)
			}
		}
		treeRequest(t, h, "", "GET", scoped, "", 401)
		// Same tree, other account: stale screen cannot read or write.
		treeRequest(t, h, "other", "GET", scoped, "", 403)
		const patch = `{"treeId":"home","viewerPersonId":"ali","revision":1,"name":"Подмена"}`
		treeRequest(t, h, "other", "PATCH", path, patch, 403)
		treeRequest(t, h, "other", "PATCH", path, `{"treeId":"home","revision":1,"name":"Подмена"}`, 403)
		const selfPatch = `{"treeId":"home","viewerPersonId":"jam","revision":1,"name":"Джамшед","variants":["Ҷамшед"]}`
		var saved struct {
			Card     card
			Revision int
		}
		body = treeRequest(t, h, "other", "PATCH", path, selfPatch, 200)
		if err := json.Unmarshal([]byte(body), &saved); err != nil || saved.Revision != 2 || saved.Card.Revision != 2 || saved.Card.Name != "Джамшед" || len(saved.Card.Variants) != 1 {
			t.Fatalf("patch %s: %v", body, err)
		}
		treeRequest(t, h, "other", "PATCH", path, selfPatch, 409)
		treeRequest(t, h, "other", "PATCH", path, `{"treeId":"home","viewerPersonId":"jam","revision":2,"name":"Джамшед"}`, 200)
		body = treeRequest(t, h, "mobile", "GET", scoped, "", 200)
		if err := json.Unmarshal([]byte(body), &p); err != nil || p.Card.Revision != 2 || p.Card.Name != "Джамшед" {
			t.Fatal(body, err)
		}
		treeRequest(t, h, "other", "PATCH", path, `{"revision":2,"variants":[]}`, 200)
		body = treeRequest(t, h, "mobile", "GET", scoped, "", 200)
		if err := json.Unmarshal([]byte(body), &p); err != nil || p.Card.Revision != 3 || p.Card.Variants == nil || len(p.Card.Variants) != 0 {
			t.Fatal(body, err)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
