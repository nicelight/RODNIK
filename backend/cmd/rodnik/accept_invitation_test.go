package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestAcceptInvitationFT002(t *testing.T) {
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
		exec := func(query string, args ...any) {
			t.Helper()
			if _, err := db.Exec(query, args...); err != nil {
				t.Fatal(err)
			}
		}
		exec(`INSERT INTO accounts(telegram_id) SELECT 9000+i FROM generate_series(3,19) i;
          INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),now() FROM accounts WHERE id>=3;
          INSERT INTO account_sessions SELECT sha256(('recv'||account_id)::bytea),account_id,channel,device_hash,now(),now()+interval '1 day',null FROM account_devices WHERE account_id>=3;
          INSERT INTO family_trees VALUES ('f'),('away');
          INSERT INTO people VALUES ('founder'),('editor'),('foreign');
          INSERT INTO cards(id,tree_id,person_id,name) VALUES ('founder','f','founder','Лола'),('editor','f','editor','Родитель'),('foreign','away','foreign','Чужой');
          INSERT INTO tree_memberships VALUES(1,'f'),(2,'f'),(19,'away');
          INSERT INTO tree_bindings VALUES(1,'f','founder'),(2,'f','editor'),(19,'away','foreign');`)
		for i := 1; i <= 10; i++ {
			id := fmt.Sprintf("target%d", i)
			exec("INSERT INTO people(id) VALUES($1)", id)
			exec("INSERT INTO cards(id,tree_id,person_id,name,variants,gender,thumbnail_key) VALUES($1,'f',$1,'Семейная карточка',ARRAY['История'],'male','fixture-photo')", id)
		}
		exec("INSERT INTO parent_links VALUES('f','target1','founder')")
		h := stageRoutes(db, t.TempDir())
		req := func(key, method, path, body string) *httptest.ResponseRecorder {
			r := httptest.NewRequest(method, path, strings.NewReader(body))
			r.Header.Set("Content-Type", "application/json")
			r.Header.Set("X-Rodnik", "1")
			if key != "" {
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			return w
		}
		mustStatus := func(w *httptest.ResponseRecorder, want int) {
			t.Helper()
			if w.Code != want {
				t.Fatalf("HTTP %d; expected %d", w.Code, want)
			}
		}
		issue := func(id string) tree.InvitationIssued {
			w := req("mobile", "POST", "/api/tree/invitations", fmt.Sprintf(`{"treeId":"f","cardId":%q}`, id))
			mustStatus(w, 201)
			var v tree.InvitationIssued
			if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil || v.Id == "" || v.Token == "" {
				t.Fatal("bad invitation")
			}
			return v
		}
		accept := func(key string, v tree.InvitationIssued) *httptest.ResponseRecorder {
			return req(key, "POST", "/api/tree/invitations/accept", fmt.Sprintf(`{"token":%q}`, v.Token))
		}
		preview := func(key string, v tree.InvitationIssued) *httptest.ResponseRecorder {
			return req(key, "POST", "/api/tree/invitations/preview", fmt.Sprintf(`{"token":%q}`, v.Token))
		}
		revoke := func(v tree.InvitationIssued) *httptest.ResponseRecorder {
			return req("mobile", "POST", "/api/access/invitations/revoke", fmt.Sprintf(`{"id":%q}`, v.Id))
		}
		state := func(v tree.InvitationIssued, want string) {
			t.Helper()
			var got string
			if err := db.QueryRow("SELECT state FROM invitations WHERE id=$1", v.Id).Scan(&got); err != nil || got != want {
				t.Fatalf("invitation state mismatch: want %s", want)
			}
		}
		membership := func(id int, wantTree, wantPerson string) {
			t.Helper()
			var treeID, personID string
			err := db.QueryRow("SELECT tree_id,person_id FROM tree_bindings WHERE account_id=$1", id).Scan(&treeID, &personID)
			if wantTree == "" {
				var count int
				if err := db.QueryRow("SELECT count(*) FROM tree_memberships WHERE account_id=$1", id).Scan(&count); err != nil || count != 0 {
					t.Fatal("unexpected membership")
				}
			} else if err != nil || treeID != wantTree || personID != wantPerson {
				t.Fatal("binding mismatch")
			}
		}
		snapshot := func() string {
			t.Helper()
			var got string
			if e := db.QueryRow(`SELECT jsonb_build_object(
             'cards',(SELECT jsonb_agg(to_jsonb(cards) ORDER BY id) FROM cards WHERE tree_id IN ('f','away')),
             'history',(SELECT jsonb_agg(to_jsonb(h) ORDER BY h.card_id,h.revision,h.field_id) FROM card_change_history h JOIN cards c ON c.id=h.card_id WHERE c.tree_id IN ('f','away')),
             'links',(SELECT jsonb_agg(to_jsonb(parent_links) ORDER BY tree_id,parent_id,child_id) FROM parent_links WHERE tree_id IN ('f','away')),
             'marriages',(SELECT jsonb_agg(to_jsonb(marriages) ORDER BY id) FROM marriages WHERE tree_id IN ('f','away'))
            )::text`).Scan(&got); e != nil {
				t.Fatal(e)
			}
			return got
		}
		// A former editor can change an unclaimed card; acceptance itself
		// preserves all family fields and the existing revision.
		mustStatus(req("other", "PATCH", "/api/tree/cards/target2", `{"revision":1,"name":"До принятия"}`), 200)
		before := snapshot()
		v := issue("target1")
		mustStatus(preview("recv3", v), 200)
		mustStatus(preview("recv4", v), 200)
		membership(3, "", "")
		membership(4, "", "")
		accepted := accept("recv4", v)
		mustStatus(accepted, 200)
		var result tree.InvitationAccepted
		if e := json.Unmarshal(accepted.Body.Bytes(), &result); e != nil || result.TreeId != "f" || result.CardId != "target1" {
			t.Fatal("wrong accepted target")
		}
		membership(4, "f", "target1")
		membership(3, "", "")
		state(v, "used")
		mustStatus(accept("recv3", v), 403)
		mustStatus(accept("recv4", v), 409)
		if snapshot() != before {
			t.Fatal("acceptance changed family data")
		}
		v = issue("target2")
		// Force failure at the final write, after membership + binding.
		exec("ALTER TABLE invitations ADD CONSTRAINT deny_used CHECK(state<>'used') NOT VALID")
		mustStatus(accept("recv3", v), 503)
		state(v, "active")
		membership(3, "", "")
		if snapshot() != before {
			t.Fatal("rollback changed family")
		}
		exec("ALTER TABLE invitations DROP CONSTRAINT deny_used")
		mustStatus(accept("recv3", v), 200)
		membership(3, "f", "target2")
		if snapshot() != before {
			t.Fatal("accepted card changed before owner edit")
		}
		mustStatus(req("other", "PATCH", "/api/tree/cards/target2", `{"revision":2,"name":"Чужая правка"}`), 403)
		mustStatus(req("recv3", "PATCH", "/api/tree/cards/target2", `{"revision":2,"name":"Владелец"}`), 200)

		race := func(a, b func() *httptest.ResponseRecorder) (*httptest.ResponseRecorder, *httptest.ResponseRecorder) {
			var x, y *httptest.ResponseRecorder
			var wg sync.WaitGroup
			ready := make(chan struct{})
			wg.Add(2)
			go func() { defer wg.Done(); <-ready; x = a() }()
			go func() { defer wg.Done(); <-ready; y = b() }()
			close(ready)
			wg.Wait()
			return x, y
		}
		v = issue("target3")
		x, y := race(func() *httptest.ResponseRecorder { return accept("recv5", v) }, func() *httptest.ResponseRecorder { return accept("recv6", v) })
		if x.Code != 200 && y.Code != 200 || x.Code == y.Code {
			t.Fatal("same token race must have one winner")
		}
		if x.Code == 200 {
			mustStatus(y, 403)
			membership(5, "f", "target3")
			membership(6, "", "")
		} else {
			mustStatus(x, 403)
			membership(6, "f", "target3")
			membership(5, "", "")
		}
		state(v, "used")
		v, w := issue("target4"), issue("target4")
		x, y = race(func() *httptest.ResponseRecorder { return accept("recv7", v) }, func() *httptest.ResponseRecorder { return accept("recv8", w) })
		if x.Code != 200 && y.Code != 200 || x.Code == y.Code {
			t.Fatal("same card race must have one winner")
		}
		if x.Code == 200 {
			mustStatus(y, 403)
			membership(7, "f", "target4")
			membership(8, "", "")
			state(v, "used")
			state(w, "active")
		} else {
			mustStatus(x, 403)
			membership(8, "f", "target4")
			membership(7, "", "")
			state(w, "used")
			state(v, "active")
		}
		v = issue("target5")
		denied := accept("recv19", v)
		mustStatus(denied, 409)
		var conflict map[string]string
		if e := json.Unmarshal(denied.Body.Bytes(), &conflict); e != nil || len(conflict) != 2 || conflict["code"] != "already_member" || len(conflict["feedbackKey"]) != 43 {
			t.Fatal("unexpected conflict details")
		}
		state(v, "active")
		membership(19, "away", "foreign")
		mustStatus(accept("recv9", v), 200)
		membership(9, "f", "target5")

		v = issue("target6")
		x, y = race(func() *httptest.ResponseRecorder { return accept("recv10", v) }, func() *httptest.ResponseRecorder {
			return req("recv10", "POST", "/api/tree", `{"name":"Своё дерево"}`)
		})
		mustStatus(y, 200)
		var started tree.TreeStarted
		if e := json.Unmarshal(y.Body.Bytes(), &started); e != nil {
			t.Fatal("bad start response")
		}
		if x.Code == 200 {
			state(v, "used")
			membership(10, "f", "target6")
			if started.TreeId != "f" || started.CardId != "target6" {
				t.Fatal("created duplicate tree")
			}
		} else {
			mustStatus(x, 409)
			state(v, "active")
			membership(10, started.TreeId, func() string {
				var id string
				if e := db.QueryRow("SELECT person_id FROM cards WHERE id=$1", started.CardId).Scan(&id); e != nil {
					t.Fatal(e)
				}
				return id
			}())
		}
		var count int
		if e := db.QueryRow("SELECT count(*) FROM tree_memberships WHERE account_id=10").Scan(&count); e != nil || count != 1 {
			t.Fatal("start/accept duplicated membership")
		}

		v = issue("target7")
		mustStatus(preview("recv11", v), 200)
		today := time.Now().UTC().Truncate(24 * time.Hour)
		exec("UPDATE cards SET birth_date=jsonb_build_object('precision','day','value',to_char($1::date,'YYYY-MM-DD')) WHERE id='target7'", today.AddDate(-14, 0, 1))
		mustStatus(accept("recv11", v), 403)
		state(v, "active")
		membership(11, "", "")
		exec("UPDATE cards SET birth_date=jsonb_build_object('precision','day','value',to_char($1::date,'YYYY-MM-DD')) WHERE id='target7'", today.AddDate(-14, 0, 0))
		mustStatus(accept("recv11", v), 200)
		membership(11, "f", "target7")

		// Wrong purpose and malformed request: never grant rights.
		exec("INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash) VALUES('interview','interview','f','target8','target8',1,sha256('fixture-interview'::bytea))")
		interview := tree.InvitationIssued{Id: "interview", Token: "fixture-interview"}
		mustStatus(preview("recv12", interview), 403)
		mustStatus(accept("recv12", interview), 403)
		mustStatus(preview("", interview), 401)
		mustStatus(accept("", interview), 401)
		membership(12, "", "")
		state(interview, "active")
		mustStatus(req("recv12", "POST", "/api/tree/invitations/accept", `{"token":"x","cardId":"target8"}`), 400)
		v = issue("target8")
		mustStatus(preview("recv12", v), 200)
		mustStatus(revoke(v), 204)
		mustStatus(accept("recv12", v), 403)
		state(v, "revoked")
		membership(12, "", "")
		v = issue("target9")
		mustStatus(accept("recv13", v), 200)
		mustStatus(revoke(v), 403)
		state(v, "used")
		v = issue("target10")
		x, y = race(func() *httptest.ResponseRecorder { return accept("recv14", v) }, func() *httptest.ResponseRecorder { return revoke(v) })
		if x.Code == 200 {
			mustStatus(y, 403)
			state(v, "used")
			membership(14, "f", "target10")
		} else {
			mustStatus(x, 403)
			mustStatus(y, 204)
			state(v, "revoked")
			membership(14, "", "")
		}
		fresh, e := testpostgres.Open(dir)
		if e != nil {
			return e
		}
		defer fresh.Close()
		var unchanged int
		if e = fresh.QueryRow("SELECT count(*) FROM cards WHERE tree_id='f'").Scan(&unchanged); e != nil || unchanged != 12 {
			t.Fatal("card count changed")
		}
		t.Log("one winner per token/card; rollback, age, purpose, member denial, start/revoke races and owner edit checked")
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
