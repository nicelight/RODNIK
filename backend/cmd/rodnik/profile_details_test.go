package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestProfileDetailsFT005AC001AC003(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.UpTo(db, "../../migrations", 15); err != nil {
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
		exec(`INSERT INTO family_trees VALUES ('f'),('away');
INSERT INTO people VALUES ('parent'),('relative'),('child'),('free'),('otherChild'),('foreign');
INSERT INTO cards(id,tree_id,person_id,name,birth_date,revision) VALUES
('p','f','parent','Мама',NULL,1),('r','f','relative','Родственник',NULL,1),
('c','f','child','Ребёнок',current_date-interval '13 years',1),('x','f','free','Джамшед','1990-02-03',2),
('d','f','otherChild','Другой',NULL,1),('z','away','foreign','Чужой',NULL,1);
INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES ('f','parent','child'),('f','parent','otherChild');
INSERT INTO tree_memberships VALUES (1,'f'),(2,'f');
INSERT INTO tree_bindings VALUES (1,'f','parent'),(2,'f','relative');
INSERT INTO card_name_history(card_id,revision,author_id,old_name,new_name,old_variants,new_variants) VALUES ('x',2,'parent','','Джамшед','{}','{}');
INSERT INTO accounts(telegram_id) VALUES (9001),(9002);
INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),now() FROM accounts WHERE id>=3;
INSERT INTO account_sessions SELECT sha256(('recv'||account_id)::bytea),account_id,channel,device_hash,now(),now()+interval '1 day',null FROM account_devices WHERE account_id>=3;
INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash,state) VALUES ('ic','tree','f','c','child',1,sha256('tokc'::bytea),'active'),('id','tree','f','d','otherChild',1,sha256('tokd'::bytea),'active');`)
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		read := func(key, viewer, id string) tree.PersonProfile {
			t.Helper()
			var p tree.PersonProfile
			body := treeRequest(t, h, key, "GET", fmt.Sprintf("/api/tree/cards/%s?treeId=f&viewerPersonId=%s", id, viewer), "", 200)
			if err = json.Unmarshal([]byte(body), &p); err != nil {
				t.Fatal(body, err)
			}
			return p
		}
		patch := func(key, viewer, id string, revision int, fields string, want int) string {
			t.Helper()
			return treeRequest(t, h, key, "PATCH", "/api/tree/cards/"+id, fmt.Sprintf(`{"treeId":"f","viewerPersonId":%q,"revision":%d,%s}`, viewer, revision, fields), want)
		}
		history := func(id string, want int) {
			t.Helper()
			var n int
			if err := db.QueryRow(`SELECT count(*) FROM card_change_history WHERE card_id=$1`, id).Scan(&n); err != nil || n != want {
				t.Fatalf("history %s=%d wanted %d err %v", id, n, want, err)
			}
		}
		p := read("mobile", "parent", "x")
		if p.Card.Revision != 2 || p.Card.Name != "Джамшед" || p.BirthDate == nil || p.BirthDate.Value != "1990-02-03" || p.BirthDate.Precision != "day" {
			t.Fatal(p)
		}
		history("x", 2)
		patch("mobile", "parent", "x", 2, `"birthPlace":"Самарканд","firstName":"Ҷамшед","birthDate":{"precision":"approximateYear","value":"1890"}`, 200)
		p = read("other", "relative", "x")
		if p.Card.Revision != 3 || p.BirthPlace == nil || *p.BirthPlace != "Самарканд" || p.BirthDate == nil || p.BirthDate.Precision != "approximateYear" || p.BirthDate.Value != "1890" {
			t.Fatal(p)
		}
		history("x", 5)
		patch("mobile", "parent", "x", 3, `"birthPlace":"Самарканд"`, 200)
		history("x", 5)
		patch("other", "relative", "x", 3, `"birthPlace":null,"deathDate":{"precision":"range","value":"1880","end":"1895"}`, 200)
		p = read("mobile", "parent", "x")
		if p.Card.Revision != 4 || p.BirthPlace != nil || p.FirstName == nil || p.BirthDate == nil || p.DeathDate == nil || p.DeathDate.End == nil || *p.DeathDate.End != "1895" {
			t.Fatal(p)
		}
		history("x", 7)
		var ok bool
		if err = db.QueryRow(`SELECT EXISTS(SELECT 1 FROM card_change_history WHERE card_id='x' AND revision=4 AND field_id='birthPlace' AND author_id='relative' AND old_value='"Самарканд"'::jsonb AND new_value='null'::jsonb)`).Scan(&ok); err != nil || !ok {
			t.Fatal(ok, err)
		}
		patch("mobile", "parent", "x", 3, `"nickname":"old-revision"`, 409)
		history("x", 7)
		patch("mobile", "parent", "x", 4, `"birthDate":{"precision":"month","value":"2014-13"}`, 400)
		patch("mobile", "parent", "z", 1, `"birthPlace":"Изменение"`, 403)
		history("x", 7)
		// Different actors and fields at the same revision: one application only.
		statuses := make(chan int, 2)
		for _, v := range []struct{ key, body string }{{"mobile", `{"treeId":"f","viewerPersonId":"parent","revision":4,"nickname":"Ник"}`}, {"other", `{"treeId":"f","viewerPersonId":"relative","revision":4,"biography":"Биография"}`}} {
			go func() {
				r := httptest.NewRequest("PATCH", "/api/tree/cards/x", strings.NewReader(v.body))
				r.Header.Set("Content-Type", "application/json")
				r.Header.Set("X-Rodnik", "1")
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: v.key})
				w := httptest.NewRecorder()
				h.ServeHTTP(w, r)
				statuses <- w.Code
			}()
		}
		a, b := <-statuses, <-statuses
		if !((a == 200 && b == 409) || (a == 409 && b == 200)) {
			t.Fatal(a, b)
		}
		history("x", 8)
		// The current published age, not the submitted replacement or its history,
		// governs write permission and acceptance. Use years relative to server today.
		year := time.Now().UTC().Year()
		accept := func(key, token string, want int) {
			treeRequest(t, h, key, "POST", "/api/tree/invitations/accept", fmt.Sprintf(`{"token":%q}`, token), want)
		}
		patch("other", "relative", "c", 1, `"birthDate":null`, 403)
		accept("recv3", "tokc", 403)
		history("c", 0)
		patch("mobile", "parent", "c", 1, fmt.Sprintf(`"birthDate":{"precision":"range","value":"%d","end":"%d"}`, year-12, year-11), 200)
		patch("other", "relative", "c", 2, `"birthDate":null`, 403)
		accept("recv3", "tokc", 403)
		history("c", 1)
		patch("mobile", "parent", "c", 2, fmt.Sprintf(`"birthDate":{"precision":"range","value":"%d","end":"%d"}`, year-15, year-12), 200)
		accept("recv3", "tokc", 200)
		history("c", 2)
		patch("mobile", "parent", "c", 3, `"birthDate":null`, 403)
		patch("recv3", "child", "c", 3, `"birthDate":null`, 200)
		history("c", 3)
		// Acceptance first on a different appropriately aged unclaimed card:
		// the former family editor may not subsequently replace the date.
		accept("recv4", "tokd", 200)
		patch("mobile", "parent", "d", 1, `"birthDate":{"precision":"year","value":"2014"}`, 403)
		history("d", 0)
		// Put both HTTP writers behind the same disposable PostgreSQL card row
		// lock. Observe each waiting SQL before releasing it, not a timed sleep.
		exec(`INSERT INTO people VALUES ('raceMinor'),('raceUnknown');
INSERT INTO cards(id,tree_id,person_id,name,birth_date) VALUES
('rm','f','raceMinor','Первый',jsonb_build_object('precision','day','value',to_char(current_date-interval '13 years','YYYY-MM-DD'))),
('ru','f','raceUnknown','Второй',NULL);
INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES ('f','parent','raceMinor'),('f','parent','raceUnknown');
INSERT INTO accounts(telegram_id) VALUES(9003),(9004);
INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),now() FROM accounts WHERE id>=5;
INSERT INTO account_sessions SELECT sha256(('recv'||account_id)::bytea),account_id,channel,device_hash,now(),now()+interval '1 day',null FROM account_devices WHERE account_id>=5;
INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash,state) VALUES ('irm','tree','f','rm','raceMinor',1,sha256('tokrm'::bytea),'active'),('iru','tree','f','ru','raceUnknown',1,sha256('tokru'::bytea),'active');`)
		requestAsync := func(key, method, path, body string) <-chan int {
			ch := make(chan int, 1)
			go func() {
				r := httptest.NewRequest(method, path, strings.NewReader(body))
				r.Header.Set("Content-Type", "application/json")
				r.Header.Set("X-Rodnik", "1")
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
				w := httptest.NewRecorder()
				h.ServeHTTP(w, r)
				ch <- w.Code
			}()
			return ch
		}
		waitLock := func(marker string) {
			t.Helper()
			deadline := time.Now().Add(5 * time.Second)
			for time.Now().Before(deadline) {
				var waiting bool
				if err := db.QueryRow(`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND wait_event_type='Lock' AND position($1 in query)>0)`, marker).Scan(&waiting); err != nil {
					t.Fatal(err)
				}
				if waiting {
					return
				}
				time.Sleep(10 * time.Millisecond)
			}
			t.Fatalf("request did not reach lock: %s", marker)
		}
		for _, tc := range []struct {
			id, recipient, token string
			patchFirst           bool
			wantPatch            int
		}{{"rm", "recv5", "tokrm", true, 200}, {"ru", "recv6", "tokru", false, 403}} {
			t.Run(tc.id, func(t *testing.T) {
				guard, err := db.Begin()
				if err != nil {
					t.Fatal(err)
				}
				defer guard.Rollback()
				var locked string
				if err = guard.QueryRow(`SELECT id FROM cards WHERE id=$1 FOR UPDATE`, tc.id).Scan(&locked); err != nil {
					t.Fatal(err)
				}
				change := func() <-chan int {
					return requestAsync("mobile", "PATCH", "/api/tree/cards/"+tc.id, `{"treeId":"f","viewerPersonId":"parent","revision":1,"birthDate":null,"nickname":"Уточнено"}`)
				}
				claim := func() <-chan int {
					return requestAsync(tc.recipient, "POST", "/api/tree/invitations/accept", fmt.Sprintf(`{"token":%q}`, tc.token))
				}
				var edited, accepted <-chan int
				if tc.patchFirst {
					edited = change()
					waitLock("LockNameCard")
					accepted = claim()
					waitLock("LockInvitationCardFacts")
				} else {
					accepted = claim()
					waitLock("LockInvitationCardFacts")
					edited = change()
					waitLock("LockNameCard")
				}
				if err = guard.Commit(); err != nil {
					t.Fatal(err)
				}
				if got := <-edited; got != tc.wantPatch {
					t.Fatalf("PATCH %d expected %d", got, tc.wantPatch)
				}
				if got := <-accepted; got != 200 {
					t.Fatal("accept", got)
				}
				if tc.patchFirst {
					history(tc.id, 2)
				} else {
					history(tc.id, 0)
				}
			})
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
