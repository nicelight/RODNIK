package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestAdditionalBiologicalParentsFT003AC003(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.UpTo(db, "../../migrations", 13); err != nil {
			return err
		}
		if err = seedSessions(db); err != nil {
			return err
		}
		if _, err = db.Exec(`
INSERT INTO family_trees VALUES ('home'),('foreign');
INSERT INTO people VALUES ('girl'),('adoptive'),('grand'),('bioMother'),('bioCandidate'),('bioGrand'),('bioSibling'),('child'),('minor'),('third'),('outsider');
INSERT INTO cards(id,tree_id,person_id,name,gender)
SELECT 'c-'||id,CASE WHEN id='outsider' THEN 'foreign' ELSE 'home' END,id,id,
CASE WHEN id IN ('girl','adoptive','grand','bioMother','bioSibling','minor','bioCandidate') THEN 'female'
WHEN id IN ('bioGrand','child') THEN 'male' ELSE NULL END
FROM people;
UPDATE cards SET birth_date=current_date - interval '5 years' WHERE person_id='minor';
INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES
 ('home','adoptive','girl'),('home','grand','adoptive'),('home','bioMother','bioSibling'),
 ('home','bioGrand','bioMother'),('home','girl','child'),('home','adoptive','minor');
INSERT INTO tree_memberships VALUES(1,'home'),(2,'home');
INSERT INTO tree_bindings VALUES(1,'home','adoptive'),(2,'home','bioMother');
INSERT INTO accounts(telegram_id) VALUES(8333);
INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),now() FROM accounts WHERE telegram_id=8333;
INSERT INTO account_sessions SELECT sha256('guest'::bytea),account_id,channel,device_hash,now(),now()+interval '1 day',NULL
FROM account_devices JOIN accounts a ON a.id=account_id WHERE telegram_id=8333;
`); err != nil {
			return err
		}
		q := tree.New(db)
		before, err := q.FamilyLinks(t.Context(), "home")
		if err != nil {
			return err
		}
		var oldBirth string
		if err = db.QueryRow(`SELECT to_char(birth_date,'YYYY-MM-DD') FROM cards WHERE person_id='minor'`).Scan(&oldBirth); err != nil {
			return err
		}
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		// The fixture above is intentionally written on schema v13, where
		// birth_date is still DATE. A subsequent migration must retain the
		// exact calendar day in the structured v16 JSONB representation.
		var birthPreserved bool
		if err := db.QueryRow(`SELECT birth_date = jsonb_build_object('precision','day','value',$1::text) FROM cards WHERE person_id='minor'`, oldBirth).Scan(&birthPreserved); err != nil || !birthPreserved {
			t.Fatalf("minor birth date migration: %v, %v", birthPreserved, err)
		}
		after, err := q.FamilyLinks(t.Context(), "home")
		if err != nil {
			return err
		}
		if !slices.Equal(before, after) || len(after) != 6 {
			t.Fatal("migration changed primary relationships")
		}
		h := stageRoutes(db, t.TempDir())
		const path = "/api/tree/links"
		const addPath = "/api/tree/cards"
		firstBody := `{"treeId":"home","parentId":"bioMother","childId":"girl","role":"additionalBiological"}`
		link := func(key, body string) tree.ParentLink {
			t.Helper()
			var result tree.ParentLink
			if err := json.Unmarshal([]byte(treeRequest(t, h, key, "POST", path, body, 200)), &result); err != nil {
				t.Fatal(err)
			}
			return result
		}
		first := link("mobile", firstBody)
		if first.Role != "additionalBiological" || first.Certainty != "confirmed" {
			t.Fatal(first)
		}
		// Concurrent cap enforcement across different actors and different
		// write entry points (new card versus existing parent).
		type attempt struct {
			status int
			body   string
			path   string
		}
		results := make(chan attempt, 2)
		for _, a := range []struct{ key, path, body string }{
			{"mobile", path, `{"treeId":"home","parentId":"bioCandidate","childId":"girl","role":"additionalBiological","certainty":"unconfirmed"}`},
			{"other", addPath, `{"treeId":"home","childId":"girl","name":"Второй биологический родитель","gender":"female","role":"additionalBiological","certainty":"unconfirmed"}`},
		} {
			go func(key, p, body string) {
				r := httptest.NewRequest("POST", p, strings.NewReader(body))
				r.Header.Set("Content-Type", "application/json")
				r.Header.Set("X-Rodnik", "1")
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
				w := httptest.NewRecorder()
				h.ServeHTTP(w, r)
				results <- attempt{w.Code, w.Body.String(), p}
			}(a.key, a.path, a.body)
		}
		a, b := <-results, <-results
		if a.status == 409 {
			a, b = b, a
		}
		if a.status != 200 || b.status != 409 {
			t.Fatal("cap race", a, b)
		}
		var conflict struct{ Code string }
		if err := json.Unmarshal([]byte(b.body), &conflict); err != nil || conflict.Code != "additional_parent_limit" {
			t.Fatalf("cap response: %s", b.body)
		}
		var second tree.ParentLink
		if a.path == addPath {
			var result tree.RelativeAdded
			if err := json.Unmarshal([]byte(a.body), &result); err != nil || result.Link == nil {
				t.Fatal(a)
			}
			second = *result.Link
		} else if err := json.Unmarshal([]byte(a.body), &second); err != nil {
			t.Fatal(err)
		}
		if second.Role != "additionalBiological" || second.Certainty != "unconfirmed" || second.ChildId != "girl" {
			t.Fatal(second)
		}
		if got := link("other", firstBody); got != first {
			t.Fatal("retry at cap changed first", got)
		}
		if got := link("mobile", `{"treeId":"home","parentId":"bioMother","childId":"girl"}`); got != first {
			t.Fatal("legacy retry changed role", got)
		}
		conflictBody := treeRequest(t, h, "mobile", "POST", path, `{"treeId":"home","parentId":"bioMother","childId":"girl","role":"primary"}`, 409)
		if err := json.Unmarshal([]byte(conflictBody), &conflict); err != nil || conflict.Code != "link_facts_conflict" {
			t.Fatal(conflictBody)
		}
		var peopleBefore, cardsBefore, edgesBefore int
		if err = db.QueryRow(`SELECT (SELECT count(*) FROM people),(SELECT count(*) FROM cards),(SELECT count(*) FROM parent_links)`).Scan(&peopleBefore, &cardsBefore, &edgesBefore); err != nil {
			return err
		}
		for _, a := range []struct{ path, body string }{
			{path, `{"treeId":"home","parentId":"third","childId":"girl","role":"additionalBiological"}`},
			{addPath, `{"treeId":"home","childId":"girl","name":"Третий","role":"additionalBiological"}`},
		} {
			raw := treeRequest(t, h, "mobile", "POST", a.path, a.body, 409)
			if err := json.Unmarshal([]byte(raw), &conflict); err != nil || conflict.Code != "additional_parent_limit" {
				t.Fatal(raw)
			}
		}
		var people, cards, edges int
		if err = db.QueryRow(`SELECT (SELECT count(*) FROM people),(SELECT count(*) FROM cards),(SELECT count(*) FROM parent_links)`).Scan(&people, &cards, &edges); err != nil {
			return err
		}
		if people != peopleBefore || cards != cardsBefore || edges != edgesBefore || edges != 8 {
			t.Fatal("third parent changed persistent graph")
		}
		if a.path == path && people != 11 || a.path == addPath && people != 12 {
			t.Fatal("failed new-card race leaked a person")
		}
		for _, body := range []string{
			`{"treeId":"home","parentId":"outsider","childId":"girl","role":"additionalBiological"}`,
			`{"treeId":"home","parentId":"bioMother","childId":"outsider","role":"additionalBiological"}`,
		} {
			if raw := treeRequest(t, h, "mobile", "POST", path, body, 403); raw != "" {
				t.Fatal("foreign data leaked", raw)
			}
		}
		read := func(key, person string) []tree.RelativeRole {
			t.Helper()
			var result []tree.RelativeRole
			raw := treeRequest(t, h, key, "GET", "/api/tree/relatives?treeId=home&personId="+person, "", 200)
			if err := json.Unmarshal([]byte(raw), &result); err != nil {
				t.Fatal(err)
			}
			return result
		}
		want := []tree.RelativeRole{
			{PersonId: "adoptive", Role: "mother", Certainty: "confirmed"},
			{PersonId: "grand", Role: "grandmother", Certainty: "confirmed"},
			{PersonId: "minor", Role: "sister", Certainty: "confirmed"},
			{PersonId: "bioMother", Role: "biologicalMother", Certainty: "confirmed"},
			{PersonId: second.ParentId, Role: "biologicalMother", Certainty: "unconfirmed"},
			{PersonId: "child", Role: "son", Certainty: "confirmed"},
		}
		got := read("desktop", "girl")
		if len(got) != len(want) {
			t.Fatal("unexpected girl roles", got)
		}
		for _, role := range want {
			if !slices.Contains(got, role) {
				t.Fatal("missing role", role)
			}
		}
		if !slices.Contains(read("other", "bioMother"), tree.RelativeRole{PersonId: "girl", Role: "biologicalDaughter", Certainty: "confirmed"}) {
			t.Fatal("missing direct reverse biological relation")
		}
		for _, pair := range [][2]string{{"bioMother", "child"}, {"child", "bioMother"}, {"bioGrand", "girl"}, {"girl", "bioGrand"}, {"bioSibling", "girl"}} {
			if slices.ContainsFunc(read("desktop", pair[0]), func(r tree.RelativeRole) bool { return r.PersonId == pair[1] }) {
				t.Fatal("traversed a terminal edge", pair)
			}
		}
		// Reuse real invitation routes: direct biological role is known, but
		// the mother's biological child's child is not her grandchild in V1.
		preview := func(key, card, inviterRole, recipientRole string) {
			t.Helper()
			var invite tree.InvitationIssued
			raw := treeRequest(t, h, key, "POST", "/api/tree/invitations", fmt.Sprintf(`{"treeId":"home","cardId":%q}`, card), 201)
			if err := json.Unmarshal([]byte(raw), &invite); err != nil {
				t.Fatal(err)
			}
			var p tree.InvitationPreview
			raw = treeRequest(t, h, "guest", "POST", "/api/tree/invitations/preview", fmt.Sprintf(`{"token":%q}`, invite.Token), 200)
			if err := json.Unmarshal([]byte(raw), &p); err != nil {
				t.Fatal(err)
			}
			if inviterRole == "" {
				if p.InviterRole != nil || p.RecipientRole != nil {
					t.Fatal("invented indirect invitation role", raw)
				}
			} else if p.InviterRole == nil || p.RecipientRole == nil || *p.InviterRole != inviterRole || *p.RecipientRole != recipientRole {
				t.Fatal("wrong invitation role", raw)
			}
		}
		preview("other", "c-girl", "mother", "daughter")
		preview("other", "c-child", "", "")
		preview("mobile", "c-child", "grandmother", "grandson")
		// A real alternate primary route is retained despite the additional edge.
		link("mobile", `{"treeId":"home","parentId":"adoptive","childId":"bioSibling"}`)
		if !slices.Contains(read("desktop", "girl"), tree.RelativeRole{PersonId: "bioSibling", Role: "sister", Certainty: "confirmed"}) {
			t.Fatal("primary alternative was suppressed")
		}

		// The symmetric create operation adds a new child to an existing
		// additional biological parent. The parent remains the authenticated
		// participant and the newly created card does not create a membership.
		var membersBefore, membersAfter int
		if err = db.QueryRow("SELECT count(*) FROM tree_memberships").Scan(&membersBefore); err != nil {
			return err
		}
		var newChild tree.RelativeAdded
		newChildRaw := treeRequest(t, h, "other", "POST", addPath, `{"treeId":"home","parentId":"bioMother","name":"Новый ребёнок","gender":"female","role":"additionalBiological"}`, 200)
		if err := json.Unmarshal([]byte(newChildRaw), &newChild); err != nil || newChild.Link == nil {
			t.Fatal("new child response", newChildRaw, err)
		}
		if *newChild.Link != (tree.ParentLink{ParentId: "bioMother", ChildId: newChild.Card.PersonId, Role: "additionalBiological", Certainty: "confirmed"}) {
			t.Fatal("new child changed edge direction or facts", newChild.Link)
		}
		if !slices.Contains(read("desktop", newChild.Card.PersonId), tree.RelativeRole{PersonId: "bioMother", Role: "biologicalMother", Certainty: "confirmed"}) ||
			!slices.Contains(read("other", "bioMother"), tree.RelativeRole{PersonId: newChild.Card.PersonId, Role: "biologicalDaughter", Certainty: "confirmed"}) {
			t.Fatal("new directly linked child not readable in both directions")
		}
		if err = db.QueryRow("SELECT count(*) FROM tree_memberships").Scan(&membersAfter); err != nil {
			return err
		}
		if membersAfter != membersBefore {
			t.Fatal("new child changed access memberships")
		}

		// A confirmed additional biological role is not a permission to edit
		// a minor who has another confirmed registered primary parent.
		link("other", `{"treeId":"home","parentId":"bioMother","childId":"minor","role":"additionalBiological"}`)
		treeRequest(t, h, "other", "PATCH", "/api/tree/cards/c-minor", `{"revision":1,"name":"Нет"}`, 403)
		treeRequest(t, h, "mobile", "PATCH", "/api/tree/cards/c-minor", `{"revision":1,"name":"Да"}`, 200)
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		h = stageRoutes(fresh, t.TempDir())
		var all struct{ Tree tree.FamilyTree }
		raw := treeRequest(t, h, "other", "GET", "/api/tree", "", 200)
		if err := json.Unmarshal([]byte(raw), &all); err != nil {
			t.Fatal(err)
		}
		if !slices.Contains(all.Tree.Links, first) || !slices.Contains(all.Tree.Links, second) || !slices.Contains(all.Tree.Links, *newChild.Link) {
			t.Fatal("lost biological edges after reconnect")
		}
		if !slices.Contains(read("other", "girl"), tree.RelativeRole{PersonId: "grand", Role: "grandmother", Certainty: "confirmed"}) {
			t.Fatal("primary ancestry disappeared")
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
