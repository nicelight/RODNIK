package main

import (
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func TestInvitationIssuesFT002AC011(t *testing.T) {
	for _, upgrade := range []bool{false, true} {
		t.Run(fmt.Sprintf("upgrade=%t", upgrade), func(t *testing.T) {
			err := testpostgres.WithCluster(func(dir string) error {
				db, err := testpostgres.Open(dir)
				if err != nil {
					return err
				}
				defer db.Close()
				if upgrade {
					if err = goose.UpTo(db, "../../migrations", 8); err != nil {
						return err
					}
				} else if err = migrateStage(db, "../../migrations"); err != nil {
					return err
				}
				if err = seedSessions(db); err != nil {
					return err
				}
				if _, err = db.Exec(`INSERT INTO family_trees VALUES('f');
 INSERT INTO people VALUES('owner'),('free'),('child');
 INSERT INTO cards(id,tree_id,person_id,name) VALUES('own','f','owner','Sender'),('fr','f','free','Recipient'),('ch','f','child','Child');
 INSERT INTO tree_memberships VALUES(1,'f');
 INSERT INTO tree_bindings VALUES(1,'f','owner');
 INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash,state)
 SELECT id,purpose,'f',card_id,person_id,1,sha256(id::bytea),state FROM
 (VALUES ('active','tree','fr','free','active'),('closed','tree','fr','free','revoked'),('spent','tree','fr','free','used'),('wrong','interview','fr','free','active'),('occupied','tree','own','owner','active'),('minor','tree','ch','child','active')) f(id,purpose,card_id,person_id,state);`); err != nil {
					return err
				}
				if upgrade {
					if err = migrateStage(db, "../../migrations"); err != nil {
						return err
					}
				}
				if _, err = db.Exec(`UPDATE cards SET birth_date=jsonb_build_object('precision','day','value',to_char(current_date,'YYYY-MM-DD')) WHERE id='ch'`); err != nil {
					return err
				}
				h := stageRoutes(db, t.TempDir())
				post := func(path, key, body string, want int, marked bool) *httptest.ResponseRecorder {
					t.Helper()
					r := httptest.NewRequest("POST", path, strings.NewReader(body))
					r.Header.Set("X-Rodnik", "1")
					r.Header.Set("Content-Type", "application/json")
					if marked {
						r.Header.Set("X-Rodnik-Invitation", "1")
					}
					if key != "" {
						r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
					}
					w := httptest.NewRecorder()
					h.ServeHTTP(w, r)
					if w.Code != want {
						t.Fatalf("journal fixture status %d want %d", w.Code, want)
					}
					return w
				}
				count := func() int {
					t.Helper()
					var n int
					if db.QueryRow("SELECT count(*) FROM invitation_issues").Scan(&n) != nil {
						t.Fatal("count failed")
					}
					return n
				}
				verify := func(w *httptest.ResponseRecorder, step, reason, source string, actor int64, feedback bool) {
					t.Helper()
					var gotStep, gotReason, gotSource string
					var gotActor sql.NullInt64
					var hash []byte
					var hasTime bool
					if err := db.QueryRow("SELECT step,reason,source,account_id,feedback_key_hash,occurred_at IS NOT NULL FROM invitation_issues ORDER BY id DESC LIMIT 1").Scan(&gotStep, &gotReason, &gotSource, &gotActor, &hash, &hasTime); err != nil {
						t.Fatal(err)
					}
					if gotStep != step || gotReason != reason || gotSource != source || !hasTime || gotActor.Valid != (actor != 0) || gotActor.Int64 != actor {
						t.Fatalf("wrong issue. step=%s reason=%s source=%s", gotStep, gotReason, gotSource)
					}
					if !feedback {
						if w.Body.Len() != 0 || len(hash) != 0 {
							t.Fatal("unexpected feedback")
						}
						return
					}
					var problem map[string]string
					if json.Unmarshal(w.Body.Bytes(), &problem) != nil || len(problem["feedbackKey"]) != 43 {
						t.Fatal("missing feedback key")
					}
					if len(problem) > 2 || (len(problem) == 2 && problem["code"] != "already_member") {
						t.Fatal("unexpected public details")
					}
					digest := sha256.Sum256([]byte(problem["feedbackKey"]))
					if string(hash) != string(digest[:]) {
						t.Fatal("feedback key not hashed")
					}
				}
				// These routes require a real journal, even for malformed input.
				for _, body := range []string{`{}`, `{"id":""}`, `{"id":2}`, `{"id":"x","id":"y"}`, `{"id":"x","token":"y"}`, `{"id":"x"}{}`} {
					verify(post("/api/access/invitations/revoke", "", body, 400, false), "revoke", "invalid_request", "server", 0, true)
				}
				for _, body := range []string{`{}`, `{"token":null}`, `{"token":1}`, `{"token":""}`, `{"token":" "}`, `{"token":"x","token":"y"}`, `{"token":"x","treeId":"f"}`, `{"token":"x","cardId":"c"}`, `{"token":"x"}{}`, `{"token":"` + strings.Repeat("a", 257) + `"}`} {
					verify(post("/api/tree/invitations/accept", "", body, 400, false), "accept", "invalid_request", "server", 0, true)
				}
				for _, v := range []struct{ path, step, body string }{{"/api/tree/invitations/accept", "accept", `{"token":"x"}`}, {"/api/access/invitations/revoke", "revoke", `{"id":"x"}`}} {
					r := httptest.NewRequest("POST", v.path, strings.NewReader(v.body))
					w := httptest.NewRecorder()
					h.ServeHTTP(w, r)
					if w.Code != 403 {
						t.Fatal("missing X-Rodnik accepted")
					}
					verify(w, v.step, "forbidden", "server", 0, true)
				}
				const preview = "/api/tree/invitations/preview"
				for _, v := range []struct {
					key, body, reason string
					status            int
					actor             int64
				}{
					{"other", `{}`, "invalid_request", 400, 2},
					{"", `{"token":"active"}`, "no_session", 401, 0},
					{"other", `{"token":"missing"}`, "unknown_token", 403, 2},
					{"other", `{"token":"wrong"}`, "wrong_purpose", 403, 2},
					{"other", `{"token":"closed"}`, "revoked", 403, 2},
					{"other", `{"token":"spent"}`, "used", 403, 2},
					{"other", `{"token":"occupied"}`, "occupied", 403, 2},
					{"mobile", `{"token":"active"}`, "already_member", 409, 1},
				} {
					n := count()
					verify(post(preview, v.key, v.body, v.status, false), "preview", v.reason, "server", v.actor, true)
					if count() != n+1 {
						t.Fatal("expected one event")
					}
				}
				verify(post("/api/tree/invitations", "other", `{"treeId":"f","cardId":"fr"}`, 403, false), "issue", "forbidden", "server", 2, true)
				verify(post("/api/tree/invitations/accept", "other", `{"token":"minor"}`, 403, false), "accept", "age_restricted", "server", 2, true)
				verify(post("/api/access/invitations/revoke", "mobile", `{"id":"closed"}`, 403, false), "revoke", "revoked", "server", 1, true)
				verify(post("/api/access/telegram/register", "", `{"nonce":"fixture","ageConfirmed":false}`, 400, true), "login", "age_restricted", "server", 0, true)
				n := count()
				post("/api/access/telegram/register", "", `{"nonce":"fixture","ageConfirmed":false}`, 400, false)
				if count() != n {
					t.Fatal("ordinary login logged")
				}
				verify(post("/api/access/invitation-issues", "", `{"step":"login","reason":"client_network"}`, 201, false), "login", "client_network", "client", 0, true)
				verify(post("/api/access/invitation-issues", "other", `{"step":"close","reason":"closed"}`, 204, false), "close", "closed", "client", 2, false)
				verify(post("/api/access/invitation-issues", "other", `{"step":"login","reason":"cancelled"}`, 204, false), "login", "cancelled", "client", 2, false)
				n = count()
				post("/api/access/invitation-issues", "other", `{"step":"preview","reason":"revoked"}`, 400, false)
				post("/api/access/invitation-issues", "other", `{"step":"preview","reason":"client_network","actor":1}`, 400, false)
				if count() != n {
					t.Fatal("forged client reason recorded")
				}
				if _, err = db.Exec(`CREATE FUNCTION fail_bind_issue() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture exception not stored'; END $$;
 CREATE TRIGGER fail_bind_issue BEFORE INSERT ON tree_bindings FOR EACH ROW EXECUTE FUNCTION fail_bind_issue()`); err != nil {
					return err
				}
				verify(post("/api/tree/invitations/accept", "other", `{"token":"active"}`, 503, false), "accept", "technical", "server", 2, true)
				n = count()
				var state string
				var members, bindings int
				if err = db.QueryRow("SELECT state,(SELECT count(*) FROM tree_memberships),(SELECT count(*) FROM tree_bindings) FROM invitations WHERE id='active'").Scan(&state, &members, &bindings); err != nil {
					return err
				}
				if state != "active" || members != 1 || bindings != 1 {
					t.Fatal("failed acceptance changed rights")
				}
				// The competing terminal transition wins, and a replay appends a separate reason.
				if _, err = db.Exec("DROP TRIGGER fail_bind_issue ON tree_bindings"); err != nil {
					return err
				}
				post("/api/access/invitations/revoke", "mobile", `{"id":"active"}`, 204, false)
				verify(post("/api/tree/invitations/accept", "other", `{"token":"active"}`, 403, false), "accept", "revoked", "server", 2, true)
				if count() != n+1 {
					t.Fatal("replay missing")
				}
				n = count()
				if _, err = db.Exec(`INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash) VALUES('race','tree','f','fr','free',1,sha256('race'::bytea))`); err != nil {
					return err
				}
				race := func(path, key, body string, start <-chan struct{}, out chan<- *httptest.ResponseRecorder) {
					<-start
					r := httptest.NewRequest("POST", path, strings.NewReader(body))
					r.Header.Set("X-Rodnik", "1")
					r.Header.Set("Content-Type", "application/json")
					r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
					w := httptest.NewRecorder()
					h.ServeHTTP(w, r)
					out <- w
				}
				start := make(chan struct{})
				accepted, revoked := make(chan *httptest.ResponseRecorder, 1), make(chan *httptest.ResponseRecorder, 1)
				go race("/api/tree/invitations/accept", "other", `{"token":"race"}`, start, accepted)
				go race("/api/access/invitations/revoke", "mobile", `{"id":"race"}`, start, revoked)
				close(start)
				a, r := <-accepted, <-revoked
				if a.Code == 200 && r.Code == 403 {
					verify(r, "revoke", "used", "server", 1, true)
				} else if a.Code == 403 && r.Code == 204 {
					verify(a, "accept", "revoked", "server", 2, true)
				} else {
					t.Fatal("invalid competing outcomes")
				}
				if count() != n+1 {
					t.Fatal("race loser missing or duplicated")
				}
				n = count()
				db.Close()
				db, err = testpostgres.Open(dir)
				if err != nil {
					return err
				}
				defer db.Close()
				if count() != n {
					t.Fatal("journal did not persist")
				}
				var unsafe int
				if err = db.QueryRow(`SELECT count(*) FROM information_schema.columns WHERE table_name='invitation_issues' AND column_name NOT IN ('id','occurred_at','step','reason','source','account_id','feedback_key_hash','feedback_phone','feedback_message')`).Scan(&unsafe); err != nil {
					return err
				}
				if unsafe != 0 {
					t.Fatal("unexpected journal data fields")
				}
				if err = db.QueryRow("SELECT count(*) FROM invitation_issues WHERE feedback_phone IS NOT NULL OR feedback_message IS NOT NULL").Scan(&unsafe); err != nil {
					return err
				}
				if unsafe != 0 {
					t.Fatal("contact appeared without explicit feedback")
				}
				return nil
			})
			if err != nil {
				t.Fatal(err)
			}
		})
	}
}
