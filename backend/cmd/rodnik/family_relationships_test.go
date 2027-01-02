package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestParentFactsFT003AC001(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		// Existing edges from before FT-003 must survive the migration.
		if err = goose.UpTo(db, "../../migrations", 11); err != nil {
			return err
		}
		if err = seedSessions(db); err != nil {
			return err
		}
		if _, err = db.Exec(`
INSERT INTO family_trees VALUES ('home'),('away');
INSERT INTO people VALUES ('father'),('existing'),('mother'),('outsider');
INSERT INTO cards(id,tree_id,person_id,name,gender) VALUES
 ('cf','home','father','Отец','male'),('ce','home','existing','Первый ребёнок','female'),
 ('cm','home','mother','Мать','female'),('co','away','outsider','Чужая карточка',NULL);
INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES
 ('home','father','existing'),('home','mother','existing');
INSERT INTO tree_memberships VALUES (1,'home'),(2,'away');
INSERT INTO tree_bindings VALUES (1,'home','father'),(2,'away','outsider');
`); err != nil {
			return err
		}
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		add := func(body string) tree.RelativeAdded {
			t.Helper()
			raw := treeRequest(t, h, "mobile", "POST", "/api/tree/cards", body, 200)
			var result tree.RelativeAdded
			if err := json.Unmarshal([]byte(raw), &result); err != nil {
				t.Fatal(err)
			}
			return result
		}
		son := add(`{"treeId":"home","parentId":"father","name":"Второй ребёнок","gender":"male","certainty":"unconfirmed"}`)
		if son.Link == nil || son.Link.ParentId != "father" || son.Link.ChildId != son.Card.PersonId ||
			son.Link.Role != "primary" || son.Link.Certainty != "unconfirmed" {
			t.Fatalf("added link: %+v", son)
		}
		unknown := add(`{"treeId":"home","name":"Самостоятельная карточка"}`)
		for _, body := range []string{
			fmt.Sprintf(`{"treeId":"home","parentId":"father","childId":%q,"certainty":"unconfirmed"}`, unknown.Card.PersonId),
			fmt.Sprintf(`{"treeId":"home","parentId":"father","childId":%q}`, unknown.Card.PersonId),
		} {
			raw := treeRequest(t, h, "mobile", "POST", "/api/tree/links", body, 200)
			var row tree.ParentLink
			if err := json.Unmarshal([]byte(raw), &row); err != nil {
				t.Fatal(err)
			}
			if row.ChildId != unknown.Card.PersonId || row.Certainty != "unconfirmed" || row.Role != "primary" {
				t.Fatalf("repeat changed persisted facts: %s", raw)
			}
		}
		raw := treeRequest(t, h, "mobile", "POST", "/api/tree/links", fmt.Sprintf(`{"treeId":"home","parentId":"father","childId":%q,"certainty":"confirmed","role":"primary"}`, unknown.Card.PersonId), 409)
		var conflict struct{ Code string }
		if err := json.Unmarshal([]byte(raw), &conflict); err != nil || conflict.Code != "link_facts_conflict" {
			t.Fatalf("conflict: %s", raw)
		}
		for _, body := range []string{
			`{"treeId":"home","name":"Нельзя","certainty":"unconfirmed"}`,
			`{"treeId":"home","name":"Нельзя","gender":"unknown"}`,
			`{"treeId":"home","parentId":"father","name":"Нельзя","certainty":"maybe"}`,
			`{"treeId":"home","parentId":"father","name":"Нельзя","role":"fake"}`,
		} {
			treeRequest(t, h, "mobile", "POST", "/api/tree/cards", body, 400)
		}
		for _, body := range []string{
			`{"treeId":"home","parentId":"father","childId":"outsider"}`,
			`{"treeId":"home","parentId":"outsider","childId":"father"}`,
		} {
			if body := treeRequest(t, h, "mobile", "POST", "/api/tree/links", body, 403); body != "" {
				t.Fatal("leaked foreign data")
			}
		}
		checkRead := func(h http.Handler) {
			t.Helper()
			var read struct{ Tree tree.FamilyTree }
			raw := treeRequest(t, h, "desktop", "GET", "/api/tree", "", 200)
			if err := json.Unmarshal([]byte(raw), &read); err != nil {
				t.Fatal(err)
			}
			expected := []tree.ParentLink{
				{ParentId: "father", ChildId: "existing", Role: "primary", Certainty: "confirmed"},
				{ParentId: "mother", ChildId: "existing", Role: "primary", Certainty: "confirmed"},
				{ParentId: "father", ChildId: son.Card.PersonId, Role: "primary", Certainty: "unconfirmed"},
				{ParentId: "father", ChildId: unknown.Card.PersonId, Role: "primary", Certainty: "unconfirmed"},
			}
			if len(read.Tree.Links) != len(expected) || len(read.Tree.Marriages) != 0 || len(read.Tree.Cards) != 5 {
				t.Fatalf("unexpected graph: %+v", read.Tree)
			}
			for _, link := range expected {
				if !slices.Contains(read.Tree.Links, link) {
					t.Fatalf("missing link %+v", link)
				}
			}
			checkNearest := func(person string, want []tree.RelativeRole) {
				t.Helper()
				var got []tree.RelativeRole
				raw := treeRequest(t, h, "desktop", "GET", "/api/tree/relatives?treeId=home&personId="+url.QueryEscape(person), "", 200)
				if err := json.Unmarshal([]byte(raw), &got); err != nil {
					t.Fatal(err)
				}
				if len(got) != len(want) {
					t.Fatalf("roles for %s: %+v", person, got)
				}
				for _, role := range want {
					if !slices.Contains(got, role) {
						t.Fatalf("missing role %+v", role)
					}
				}
			}
			checkNearest("existing", []tree.RelativeRole{
				{PersonId: "father", Role: "father", Certainty: "confirmed"},
				{PersonId: "mother", Role: "mother", Certainty: "confirmed"},
				{PersonId: son.Card.PersonId, Role: "brother", Certainty: "unconfirmed"},
				{PersonId: unknown.Card.PersonId, Role: "sibling", Certainty: "unconfirmed"},
			})
			checkNearest(son.Card.PersonId, []tree.RelativeRole{
				{PersonId: "father", Role: "father", Certainty: "unconfirmed"},
				{PersonId: "existing", Role: "sister", Certainty: "unconfirmed"},
				{PersonId: unknown.Card.PersonId, Role: "sibling", Certainty: "unconfirmed"},
			})
			for _, query := range []string{"treeId=away&personId=outsider", "treeId=home&personId=outsider"} {
				if body := treeRequest(t, h, "desktop", "GET", "/api/tree/relatives?"+query, "", 403); body != "" {
					t.Fatal("leaked roles")
				}
			}
			treeRequest(t, h, "desktop", "GET", "/api/tree/relatives?treeId=home&personId=", "", 400)
			treeRequest(t, h, "desktop", "GET", "/api/tree/relatives?treeId=home&personId=existing&personId=mother", "", 400)
			treeRequest(t, h, "", "GET", "/api/tree/relatives?treeId=home&personId=existing", "", 401)
		}
		checkRead(h)
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		checkRead(stageRoutes(fresh, t.TempDir()))
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

// An unconfirmed assertion cannot let someone bypass the registered parent
// protection for a child's card, and does not suppress their confirmed parent.
func TestUnconfirmedParentDoesNotGrantNameEditFT003(t *testing.T) {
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
INSERT INTO family_trees VALUES ('home');
INSERT INTO people VALUES ('claimant'),('confirmed'),('child');
INSERT INTO cards(id,tree_id,person_id,name,birth_date) VALUES
 ('a','home','claimant','Участник',NULL),
 ('b','home','confirmed','Мать',NULL),
 ('c','home','child','Ребёнок',jsonb_build_object('precision','day','value',to_char(current_date - interval '5 years','YYYY-MM-DD')));
INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES ('home','confirmed','child');
INSERT INTO tree_memberships VALUES (1,'home'),(2,'home');
INSERT INTO tree_bindings VALUES (1,'home','claimant'),(2,'home','confirmed');
`); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		treeRequest(t, h, "mobile", "POST", "/api/tree/links", `{"treeId":"home","parentId":"claimant","childId":"child","certainty":"unconfirmed"}`, 200)
		treeRequest(t, h, "mobile", "PATCH", "/api/tree/cards/c", `{"revision":1,"name":"Чужая правка"}`, 403)
		treeRequest(t, h, "other", "PATCH", "/api/tree/cards/c", `{"revision":1,"name":"Правка матери"}`, 200)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
