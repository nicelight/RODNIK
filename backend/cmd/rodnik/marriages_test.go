package main

import (
	"encoding/json"
	"fmt"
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

func TestMarriageHistoryFT003AC002(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.UpTo(db, "../../migrations", 12); err != nil {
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
		exec(`
INSERT INTO family_trees VALUES ('home'),('away');
INSERT INTO people VALUES ('ali'),('first'),('second'),('third'),('child1'),('child2'),('legacyA'),('legacyB'),('awayA'),('awayB');
INSERT INTO cards(id,tree_id,person_id,name)
SELECT 'c-'||id, CASE WHEN id IN ('awayA','awayB') THEN 'away' ELSE 'home' END,id,id FROM people;
INSERT INTO tree_memberships VALUES (1,'home'),(2,'home');
INSERT INTO tree_bindings VALUES (1,'home','ali'),(2,'home','first');
INSERT INTO accounts(telegram_id) VALUES (8333);
INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),now() FROM accounts WHERE telegram_id=8333;
INSERT INTO account_sessions SELECT sha256('away-session'::bytea),account_id,channel,device_hash,now(),now()+interval '1 day',NULL
 FROM account_devices JOIN accounts a ON a.id=account_id WHERE telegram_id=8333;
INSERT INTO tree_memberships SELECT id,'away' FROM accounts WHERE telegram_id=8333;
INSERT INTO tree_bindings SELECT id,'away','awayA' FROM accounts WHERE telegram_id=8333;
INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES
 ('home','ali','child1'),('home','first','child1'),('home','ali','child2'),('home','second','child2');
INSERT INTO marriages(id,tree_id,first_id,second_id,active) VALUES
 ('historic','home','first','ali',false),
 ('legacy1','home','legacyA','legacyB',true),
 ('legacy2','home','legacyB','legacyA',true),
 ('away-union','away','awayA','awayB',true);
`)
		snapshot := func(marriages bool) string {
			t.Helper()
			query := `SELECT json_build_array(
(SELECT json_agg(c ORDER BY id) FROM cards c),
(SELECT json_agg(l ORDER BY tree_id,parent_id,child_id) FROM parent_links l),
(SELECT json_agg(b ORDER BY account_id,tree_id) FROM tree_bindings b),
(SELECT json_agg(m ORDER BY account_id,tree_id) FROM tree_memberships m)`
			if marriages {
				query += `,(SELECT json_agg(m ORDER BY id) FROM marriages m)`
			}
			query += `)::text`
			var data string
			if err := db.QueryRow(query).Scan(&data); err != nil {
				t.Fatal(err)
			}
			return data
		}
		beforeMigration := snapshot(true)
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		if snapshot(true) != beforeMigration {
			t.Fatal("marriage migration erased or recategorized existing records")
		}
		unchangedFamily := snapshot(false)
		h := stageRoutes(db, t.TempDir())
		const path = "/api/tree/marriages"
		readMarriage := func(raw string) tree.Marriage {
			t.Helper()
			var result tree.Marriage
			if err := json.Unmarshal([]byte(raw), &result); err != nil {
				t.Fatal(err)
			}
			return result
		}
		create := func(key, first, second string) tree.Marriage {
			t.Helper()
			return readMarriage(treeRequest(t, h, key, "POST", path, fmt.Sprintf(`{"treeId":"home","firstId":%q,"secondId":%q}`, first, second), 200))
		}
		divorce := func(key, id string) tree.Marriage {
			t.Helper()
			return readMarriage(treeRequest(t, h, key, "PATCH", path+"/"+id, `{"treeId":"home","active":false}`, 200))
		}
		// An old duplicate pair is not rewritten or extended; lookup is deterministic.
		if got := create("mobile", "legacyB", "legacyA"); got.Id != "legacy1" || !got.Active {
			t.Fatalf("legacy retry did not reuse a deterministic active row: %+v", got)
		}
		if snapshot(true) != beforeMigration {
			t.Fatal("legacy retry changed history")
		}
		// Two different members attempt the same unordered pair concurrently.
		type response struct {
			status int
			body   string
		}
		results := make(chan response, 2)
		for i, key := range []string{"mobile", "other"} {
			first, second := "ali", "first"
			if i == 1 {
				first, second = second, first
			}
			go func(key, first, second string) {
				r := httptest.NewRequest("POST", path, strings.NewReader(fmt.Sprintf(`{"treeId":"home","firstId":%q,"secondId":%q}`, first, second)))
				r.Header.Set("Content-Type", "application/json")
				r.Header.Set("X-Rodnik", "1")
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
				w := httptest.NewRecorder()
				h.ServeHTTP(w, r)
				results <- response{w.Code, w.Body.String()}
			}(key, first, second)
		}
		one, two := <-results, <-results
		if one.status != 200 || two.status != 200 {
			t.Fatal("race", one, two)
		}
		first := readMarriage(one.body)
		if got := readMarriage(two.body); got != first || !got.Active || got.Id == "" || got.Id == "historic" {
			t.Fatalf("repeat/race created a second union: %+v %+v", first, got)
		}
		second := create("mobile", "ali", "second")
		if second.Id == first.Id || !second.Active {
			t.Fatal("second active union failed", second)
		}
		if reversed := create("mobile", "second", "ali"); reversed != second {
			t.Fatal("reverse retry changed pair", reversed)
		}

		beforeFailures := snapshot(true)
		for _, tc := range []struct {
			key, body string
			status    int
		}{
			{"", `{"treeId":"home","firstId":"ali","secondId":"first"}`, 401},
			{"away-session", `{"treeId":"home","firstId":"ali","secondId":"first"}`, 403},
			{"mobile", `{"treeId":"away","firstId":"awayA","secondId":"awayB"}`, 403},
			{"mobile", `{"treeId":"home","firstId":"ali","secondId":"awayA"}`, 403},
			{"mobile", `{"treeId":"home","firstId":"awayA","secondId":"ali"}`, 403},
			{"mobile", `{"treeId":"home","firstId":"ali","secondId":"ali"}`, 400},
			{"mobile", `{"treeId":"home","firstId":"ali"}`, 400},
		} {
			if body := treeRequest(t, h, tc.key, "POST", path, tc.body, tc.status); body != "" {
				t.Fatal("denial leaked data", body)
			}
		}
		for _, tc := range []struct {
			key, id, body string
			status        int
		}{
			{"", first.Id, `{"treeId":"home","active":false}`, 401},
			{"away-session", first.Id, `{"treeId":"home","active":false}`, 403},
			{"mobile", "away-union", `{"treeId":"home","active":false}`, 403},
			{"mobile", "away-union", `{"treeId":"away","active":false}`, 403},
			{"mobile", first.Id, `{"treeId":"home","active":true}`, 400},
			{"mobile", first.Id, `{"treeId":"home"}`, 400},
			{"mobile", first.Id, `{"treeId":"home","active":null}`, 400},
		} {
			if body := treeRequest(t, h, tc.key, "PATCH", path+"/"+tc.id, tc.body, tc.status); body != "" {
				t.Fatal("denial leaked data", body)
			}
		}
		exec(`CREATE FUNCTION abort_marriage() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'abort'; END $$;
CREATE TRIGGER fail_marriage BEFORE INSERT OR UPDATE ON marriages FOR EACH ROW EXECUTE FUNCTION abort_marriage();`)
		treeRequest(t, h, "mobile", "POST", path, `{"treeId":"home","firstId":"first","secondId":"legacyA"}`, 503)
		treeRequest(t, h, "mobile", "PATCH", path+"/"+first.Id, `{"treeId":"home","active":false}`, 503)
		exec("DROP TRIGGER fail_marriage ON marriages")
		if snapshot(true) != beforeFailures {
			t.Fatal("failed write changed data")
		}

		divorced := divorce("other", first.Id)
		expected := first
		expected.Active = false
		if divorced != expected || divorce("mobile", first.Id) != expected {
			t.Fatal("divorce changed pair or ID", divorced)
		}
		if snapshot(false) != unchangedFamily {
			t.Fatal("divorce changed non-marriage family records")
		}
		readFamily := func(h http.Handler, key string) tree.FamilyTree {
			t.Helper()
			var reply struct{ Tree tree.FamilyTree }
			if err := json.Unmarshal([]byte(treeRequest(t, h, key, "GET", "/api/tree", "", 200)), &reply); err != nil {
				t.Fatal(err)
			}
			return reply.Tree
		}
		third := create("mobile", "ali", "third")
		if snapshot(false) != unchangedFamily {
			t.Fatal("new marriage modified unrelated family records")
		}
		ali, former := readFamily(h, "desktop"), readFamily(h, "other")
		if ali.TreeId != former.TreeId || !reflect.DeepEqual(ali.Marriages, former.Marriages) || !reflect.DeepEqual(ali.Links, former.Links) ||
			!reflect.DeepEqual(ali.Cards, former.Cards) || ali.PersonId == former.PersonId ||
			!slices.Contains(former.Marriages, third) || !slices.Contains(former.Marriages, expected) {
			t.Fatal("marriage changed membership or former spouse read access", ali, former)
		}
		// While still divorced, the former spouse remains a participant and
		// can add new relatives and read the other active unions.
		var added tree.RelativeAdded
		raw := treeRequest(t, h, "other", "POST", "/api/tree/cards", `{"treeId":"home","childId":"first","name":"Новый родственник"}`, 200)
		if err := json.Unmarshal([]byte(raw), &added); err != nil {
			t.Fatal(err)
		}
		for _, key := range []string{"desktop", "other"} {
			family := readFamily(h, key)
			if !slices.ContainsFunc(family.Cards, func(c tree.FamilyCard) bool { return c.Id == added.Card.Id }) ||
				!slices.Contains(family.Marriages, second) || !slices.Contains(family.Marriages, third) ||
				len(family.Links) != 5 {
				t.Fatal("new branch not visible while divorced", family)
			}
		}
		newFamily := snapshot(false)
		// Remarry after the end. Replaying a stale divorce must not close the new union.
		repeated := create("mobile", "first", "ali")
		if repeated.Id == first.Id || repeated.Id == "historic" || !repeated.Active {
			t.Fatal("lost historical marriage", repeated)
		}
		if stale := divorce("mobile", first.Id); stale != expected {
			t.Fatal("stale divorce altered union", stale)
		}
		if snapshot(false) != newFamily {
			t.Fatal("remarriage changed non-marriage family records")
		}
		ali = readFamily(h, "desktop")
		history := []tree.Marriage{
			{Id: "historic", FirstId: "first", SecondId: "ali", Active: false}, expected, second, third, repeated,
			{Id: "legacy1", FirstId: "legacyA", SecondId: "legacyB", Active: true},
			{Id: "legacy2", FirstId: "legacyB", SecondId: "legacyA", Active: true},
		}
		if len(ali.Marriages) != len(history) || len(ali.Links) != 5 {
			t.Fatal("lost records", ali)
		}
		for _, m := range history {
			if !slices.Contains(ali.Marriages, m) {
				t.Fatal("missing union", m)
			}
		}
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		h = stageRoutes(fresh, t.TempDir())
		for _, key := range []string{"desktop", "other"} {
			family := readFamily(h, key)
			if !slices.ContainsFunc(family.Cards, func(c tree.FamilyCard) bool { return c.Id == added.Card.Id }) ||
				!slices.Contains(family.Marriages, second) || !slices.Contains(family.Marriages, repeated) ||
				len(family.Links) != 5 {
				t.Fatal("new branch not visible after divorce", family)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
