package access

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func TestInvitationIssueFilterFormat(t *testing.T) {
	mux := http.NewServeMux()
	Register(mux, nil)
	for _, query := range []string{
		"page=0", "page=-1", "page=abc", "page=1&page=2", "page=9223372036854775808",
		"accountId=0", "accountId=-2", "accountId=foo", "accountId=", "reason=other",
		"reason=used&reason=revoked", "from=2027-11-30", "to=bad", "from=2027-12-01T00:00:00Z&to=2027-11-30T00:00:00Z", "token=secret",
	} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/access/admin/invitation-issues?"+query, nil))
		if w.Code != 400 || w.Body.Len() != 0 {
			t.Fatalf("malformed filter %q: status %d", query, w.Code)
		}
	}
	filters, page, ok := invitationIssueFilters("accountId=17&reason=already_member&from=2027-11-30T00:00:00Z&to=2027-12-01T00:00:00Z&page=2")
	if !ok || page != 2 || filters.AccountID.Int64 != 17 || filters.Reason.String != "already_member" || !filters.FromTime.Valid || !filters.ToTime.Valid {
		t.Fatal("combined filters invalid")
	}
	if _, page, ok := invitationIssueFilters(""); !ok || page != 1 {
		t.Fatal("default page invalid")
	}
}

func TestVerifiedTelegramUsername(t *testing.T) {
	for _, raw := range []string{`null`, `3`, `{}`, `""`, `"bad/path"`, `"@name"`, `"x y"`, `"<script>"`, `"` + strings.Repeat("a", 33) + `"`} {
		if verifiedTelegramUsername(json.RawMessage(raw)).Valid {
			t.Fatalf("unsafe username accepted")
		}
	}
	name := verifiedTelegramUsername(json.RawMessage(`"fixture_User42"`))
	if !name.Valid || name.String != "fixture_User42" {
		t.Fatal("verified username rejected")
	}
}

func TestInvitationIssueJournalFT002AC012(t *testing.T) {
	must(t, testpostgres.WithCluster(func(stage string) error {
		return testpostgres.WithCluster(func(prod string) error {
			db, err := testpostgres.Open(stage)
			if err != nil {
				return err
			}
			defer db.Close()
			// Upgrade a populated previous schema. Existing account survives
			// and does not gain an invented username.
			must(t, goose.UpTo(db, "../migrations", 9))
			seedCounts(t, db, 2)
			_, err = db.Exec("INSERT INTO invitation_issues(occurred_at,step,reason,source) VALUES($1,'close','closed','client')", initial.Add(-time.Hour))
			must(t, err)
			must(t, goose.Up(db, "../migrations"))
			a := setup(t, db, client)
			a.service.adminLogin, a.service.adminPassword = "stage-admin", "stage-pass"
			b := countsSite(t, prod)
			seedCounts(t, b.service.db, 1)
			_, err = b.service.db.Exec("INSERT INTO invitation_issues(occurred_at,step,reason,source) VALUES($1,'login','no_session','server')", initial)
			must(t, err)
			// A signed username is persisted through registration only, and
			// changed by subsequent verified sign-in, never request JSON.
			var old sql.NullString
			must(t, db.QueryRow("SELECT telegram_username FROM accounts WHERE id=1").Scan(&old))
			if old.Valid {
				t.Fatal("migration invented username")
			}
			begin := func() (*http.Cookie, string) {
				w := a.request(t, base, "", "1", 200)
				var payload struct{ Nonce string }
				must(t, json.Unmarshal(w.Body.Bytes(), &payload))
				return issued(t, w, attemptCookie), payload.Nonce
			}
			cookie, nonce := begin()
			token := a.sign(t, nonce, client, a.now.Add(time.Hour), "fixture_First")
			a.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q,"username":"fake"}`, token), "1", 400, cookie)
			a.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q}`, token), "1", 202, cookie)
			a.request(t, base+"/register", fmt.Sprintf(`{"nonce":%q,"ageConfirmed":true}`, nonce), "1", 204, cookie)
			var registered int64
			var name sql.NullString
			must(t, db.QueryRow("SELECT id,telegram_username FROM accounts WHERE telegram_id=$1", userID).Scan(&registered, &name))
			if !name.Valid || name.String != "fixture_First" {
				t.Fatal("signed username not retained")
			}
			cookie, nonce = begin()
			token = a.sign(t, nonce, client, a.now.Add(time.Hour), "fixture_Updated")
			a.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q}`, token), "1", 204, cookie)
			must(t, db.QueryRow("SELECT telegram_username FROM accounts WHERE id=$1", registered).Scan(&name))
			if !name.Valid || name.String != "fixture_Updated" {
				t.Fatal("signed username not updated")
			}
			// 54 events in stage, grouped by identical timestamps. The final
			// pair creates the exact already_member filter target.
			for i := 0; i < 53; i++ {
				reason := "used"
				var actor any
				if i%2 == 0 {
					actor = registered
					reason = "occupied"
				}
				if i >= 51 {
					actor = registered
					reason = "already_member"
				}
				_, err = db.Exec("INSERT INTO invitation_issues(occurred_at,step,reason,source,account_id,feedback_key_hash) VALUES($1,'preview',$2,'server',$3,sha256($4::bytea))", initial.Add(time.Duration(i/2)*time.Second), reason, actor, fmt.Sprint("fixture", i))
				must(t, err)
			}
			admin, foreign := countsAdmin(t, a), countsAdmin(t, b)
			get := func(f *fixture, key, query string, status int) InvitationIssuePage {
				t.Helper()
				r := httptest.NewRequest(http.MethodGet, "/api/access/admin/invitation-issues?"+query, nil)
				if key != "" {
					r.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
				}
				w := httptest.NewRecorder()
				f.mux.ServeHTTP(w, r)
				if w.Code != status || w.Header().Get("Cache-Control") != "no-store" {
					t.Fatalf("journal HTTP %d expected %d", w.Code, status)
				}
				if status != 200 {
					if w.Body.Len() != 0 {
						t.Fatal("data on denial")
					}
					return InvitationIssuePage{}
				}
				var page InvitationIssuePage
				must(t, json.Unmarshal(w.Body.Bytes(), &page))
				var raw struct{ Issues []map[string]any }
				must(t, json.Unmarshal(w.Body.Bytes(), &raw))
				for _, row := range raw.Issues {
					if len(row) != 8 {
						t.Fatal("journal exposed unexpected fields")
					}
					for _, k := range []string{"id", "occurredAt", "step", "reason", "accountId", "telegramUsername", "phone", "message"} {
						if _, ok := row[k]; !ok {
							t.Fatal("field absent")
						}
					}
				}
				return page
			}
			one, two := get(a, admin, "page=1", 200), get(a, admin, "page=2", 200)
			if one.Total != 54 || len(one.Issues) != 50 || len(two.Issues) != 4 || two.Total != 54 {
				t.Fatal("pagination mismatch")
			}
			rows, err := db.Query("SELECT id::text FROM invitation_issues ORDER BY occurred_at DESC,id DESC")
			must(t, err)
			defer rows.Close()
			all := append(one.Issues, two.Issues...)
			for _, item := range all {
				var id string
				if !rows.Next() {
					t.Fatal("missing DB row")
				}
				must(t, rows.Scan(&id))
				if id != item.Id {
					t.Fatal("ordering mismatch")
				}
			}
			must(t, rows.Err())
			rows.Close()
			empty := get(a, admin, "page=9223372036854775807", 200)
			if empty.Total != 54 || len(empty.Issues) != 0 {
				t.Fatal("late page wrapped")
			}
			filter := url.Values{"accountId": {fmt.Sprint(registered)}, "reason": {"already_member"}, "from": {initial.Add(25 * time.Second).Format(time.RFC3339)}, "to": {initial.Add(26 * time.Second).Format(time.RFC3339)}}
			filtered := get(a, admin, filter.Encode(), 200)
			if filtered.Total != 1 || len(filtered.Issues) != 1 || filtered.Issues[0].TelegramUsername == nil || *filtered.Issues[0].TelegramUsername != "fixture_Updated" || filtered.Issues[0].Phone != nil || filtered.Issues[0].Message != nil {
				t.Fatal("combined filter/contact mismatch")
			}
			if all[len(all)-1].AccountId != nil || all[len(all)-1].TelegramUsername != nil {
				t.Fatal("anonymous event had participant")
			}
			get(a, "", "", 401)
			get(a, "phone", "", 403)
			get(a, foreign, "", 401)
			get(b, admin, "", 401)
			if page := get(b, foreign, "", 200); page.Total != 1 || page.Issues[0].Reason != "no_session" {
				t.Fatal("environment mixed")
			}
			a.request(t, "/api/access/logout", "", "1", 204, &http.Cookie{Name: sessionCookie, Value: admin})
			get(a, admin, "page=2", 401)
			// An absent optional profile claim preserves the last verified name; a present empty claim clears it.
			cookie, nonce = begin()
			token = a.sign(t, nonce, client, a.now.Add(time.Hour))
			a.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q}`, token), "1", 204, cookie)
			must(t, db.QueryRow("SELECT telegram_username FROM accounts WHERE id=$1", registered).Scan(&name))
			if !name.Valid || name.String != "fixture_Updated" {
				t.Fatal("absent optional claim lost last verified username")
			}
			cookie, nonce = begin()
			token = a.sign(t, nonce, client, a.now.Add(time.Hour), "")
			a.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q}`, token), "1", 204, cookie)
			must(t, db.QueryRow("SELECT telegram_username FROM accounts WHERE id=$1", registered).Scan(&name))
			if name.Valid {
				t.Fatal("explicit empty claim retained old username")
			}
			fresh, err := testpostgres.Open(stage)
			if err != nil {
				return err
			}
			defer fresh.Close()
			var count int
			must(t, fresh.QueryRow("SELECT count(*) FROM invitation_issues").Scan(&count))
			if count != 54 {
				t.Fatal("journal lost records")
			}
			t.Log("upgrade, signed username, filter bounds, pages and environment isolation checked")
			return nil
		})
	}))
}
