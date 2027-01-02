package main

import (
	"encoding/json"
	"fmt"
	"testing"

	"rodnik/internal/testpostgres"
)

func TestProfileEntriesFT005AC002(t *testing.T) {
	if err := testpostgres.WithCluster(func(dir string) error {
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
INSERT INTO family_trees VALUES ('home');
INSERT INTO people VALUES ('ali'),('jam');
INSERT INTO cards(id,tree_id,person_id,name) VALUES ('a','home','ali','Али'),('j','home','jam','Ҷамшед');
INSERT INTO tree_memberships VALUES (1,'home'),(2,'home');
INSERT INTO tree_bindings VALUES (1,'home','ali'),(2,'home','jam');
`); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		type entry struct {
			Id, Organization, Position, Institution, Country, Village, Name, URL string
			StartDate, EndDate                                                   map[string]string
		}
		type profile struct {
			Work, Education, Residence, Interests, SocialLinks []entry
			Card                                               struct{ Revision int }
		}
		read := func() profile {
			t.Helper()
			var p profile
			body := treeRequest(t, h, "mobile", "GET", "/api/tree/cards/a?treeId=home&viewerPersonId=ali", "", 200)
			if err := json.Unmarshal([]byte(body), &p); err != nil {
				t.Fatal(body, err)
			}
			return p
		}
		patch := func(revision int, fields string, status int) {
			t.Helper()
			treeRequest(t, h, "mobile", "PATCH", "/api/tree/cards/a", fmt.Sprintf(`{"treeId":"home","viewerPersonId":"ali","revision":%d,%s}`, revision, fields), status)
		}
		if p := read(); len(p.Work) != 0 || len(p.Education) != 0 {
			t.Fatal(p)
		}
		patch(1, `"work":{"add":[{"organization":"Завод"},{"organization":"Завод"}]},"education":{"add":[{"institution":"Школа"}]},"residence":{"add":[{"country":"Таджикистан","startDate":{"precision":"range","value":"1880","end":"1895"}}]},"interests":{"add":[{"name":"Растения"}]},"socialLinks":{"add":[{"url":"https://example.org/Али"}]}`, 200)
		p := read()
		if p.Card.Revision != 2 || len(p.Work) != 2 || len(p.Education) != 1 || len(p.Residence) != 1 || len(p.Interests) != 1 || len(p.SocialLinks) != 1 {
			t.Fatal(p)
		}
		a, b := p.Work[0].Id, p.Work[1].Id
		if a == "" || b == "" || a == b || p.Work[0].Organization != "Завод" || p.SocialLinks[0].URL != "https://example.org/Али" || p.Residence[0].StartDate["end"] != "1895" {
			t.Fatal(p)
		}
		patch(2, fmt.Sprintf(`"work":{"update":[{"id":%q,"position":"Инженер","endDate":{"precision":"approximateYear","value":"1990"}}],"order":[{"id":%q},{"id":%q}]}`, a, b, a), 200)
		p = read()
		if p.Card.Revision != 3 || p.Work[0].Id != b || p.Work[1].Id != a || p.Work[1].Organization != "Завод" || p.Work[1].Position != "Инженер" || p.Work[1].EndDate["value"] != "1990" {
			t.Fatal(p)
		}
		// Foreign card, invalid scheme, contradictory order, stale whole-card revision.
		patch(3, fmt.Sprintf(`"work":{"remove":[%q]}`, p.Education[0].Id), 400)
		patch(3, `"socialLinks":{"add":[{"url":"javascript:alert(1)"}]}`, 400)
		patch(3, fmt.Sprintf(`"work":{"order":[{"id":%q},{"id":%q}]}`, a, a), 400)
		patch(2, `"biography":"устаревшая"`, 409)
		treeRequest(t, h, "other", "PATCH", "/api/tree/cards/j", `{"treeId":"home","viewerPersonId":"jam","revision":1,"work":{"add":[{"organization":"Чужая"}]}}`, 200)
		var foreignID string
		if err = db.QueryRow("SELECT id FROM card_profile_entries WHERE card_id='j'").Scan(&foreignID); err != nil {
			return err
		}
		patch(3, fmt.Sprintf(`"work":{"update":[{"id":%q,"position":"Нет"}]}`, foreignID), 400)
		patch(3, fmt.Sprintf(`"work":{"remove":[%q],"update":[{"id":%q,"position":null}],"add":[{"organization":"Новая"}],"order":[{"added":0},{"id":%q}]}`, b, a, a), 200)
		p = read()
		if p.Card.Revision != 4 || len(p.Work) != 2 || p.Work[1].Id != a || p.Work[0].Organization != "Новая" || p.Work[1].Position != "" || p.Work[1].Organization != "Завод" || len(p.Education) != 1 {
			t.Fatal(p)
		}
		patch(4, fmt.Sprintf(`"work":{"update":[{"id":%q,"position":null}]}`, a), 200)
		if p = read(); p.Card.Revision != 4 {
			t.Fatal("no-op revised", p)
		}
		var count int
		if err = db.QueryRow("SELECT count(*) FROM card_change_history WHERE card_id='a' AND field_id='work:'||$1 AND author_id='ali'", a).Scan(&count); err != nil {
			return err
		}
		if count != 3 {
			t.Fatalf("stable entry history count = %d", count)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
}
