package access

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func TestInvitationFeedbackFormat(t *testing.T) {
	mux := http.NewServeMux()
	Register(mux, nil)
	for _, body := range []string{
		`{}`, `{"feedbackKey":"x","phone":5,"message":"y"}`, `{"feedbackKey":"x","phone":"+000 001","message":null}`,
		`{"feedbackKey":"x","phone":"+000 001","message":" "}`, `{"feedbackKey":"","phone":"+000 001","message":"y"}`,
		`{"feedbackKey":"x","phone":"no number","message":"y"}`, `{"feedbackKey":"x","phone":"+000 001","message":"y","accountId":1}`,
		`{"feedbackKey":"x","feedbackKey":"y","phone":"+000 001","message":"y"}`,
		`{"feedbackKey":"x","phone":"+000 001","message":"y"}{}`,
		`{"feedbackKey":"x","phone":"+000 001","message":"` + strings.Repeat("a", 4001) + `"}`,
	} {
		r := httptest.NewRequest("POST", "/api/access/invitation-feedback", strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Rodnik", "1")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != 400 || w.Body.Len() != 0 {
			t.Fatal("malformed feedback accepted")
		}
	}
	valid := `{"feedbackKey":"x","phone":"+000 (001) 23-45","message":"<b>строка</b>"}`
	r := httptest.NewRequest("POST", "/api/access/invitation-feedback", strings.NewReader(valid))
	r.Header.Set("Content-Type", "application/json")
	body, ok := invitationFeedbackBody(r)
	if !ok || body.Phone != "+000 (001) 23-45" || body.Message != "<b>строка</b>" {
		t.Fatal("valid exact pair not parsed")
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, httptest.NewRequest("POST", "/api/access/invitation-feedback", strings.NewReader(valid)))
	if w.Code != 403 {
		t.Fatal("missing X-Rodnik accepted")
	}
}

func TestInvitationFeedbackFT002AC013(t *testing.T) {
	must(t, testpostgres.WithCluster(func(dir string) error {
		return testpostgres.WithCluster(func(foreignDir string) error {
			db, err := testpostgres.Open(dir)
			if err != nil {
				return err
			}
			defer db.Close()
			must(t, goose.UpTo(db, "../migrations", 10))
			seedCounts(t, db, 2)
			_, err = db.Exec("INSERT INTO invitation_issues(occurred_at,step,reason,source,feedback_key_hash) VALUES($1,'preview','unknown_token','server',sha256('old-fixture'::bytea))", initial.Add(-time.Second))
			must(t, err)
			must(t, goose.Up(db, "../migrations"))
			a := setup(t, db, client)
			a.service.adminLogin = "fixture-admin"
			a.service.adminPassword = "fixture-password"
			b := countsSite(t, foreignDir)
			admin, foreign := countsAdmin(t, a), countsAdmin(t, b)
			const endpoint = "/api/access/invitation-feedback"
			newKey := func(key string) string {
				r := httptest.NewRequest("POST", "/api/access/invitation-issues", strings.NewReader(`{"step":"preview","reason":"client_network"}`))
				r.Header.Set("X-Rodnik", "1")
				r.Header.Set("Content-Type", "application/json")
				if key != "" {
					r.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
				}
				w := httptest.NewRecorder()
				a.mux.ServeHTTP(w, r)
				if w.Code != 201 {
					t.Fatal("fixture key creation failed")
				}
				var v InvitationIssueKey
				must(t, json.Unmarshal(w.Body.Bytes(), &v))
				if len(v.FeedbackKey) != 43 {
					t.Fatal("missing key")
				}
				return v.FeedbackKey
			}
			keyA, keyB, keyRace := newKey(""), newKey("phone"), newKey("tablet")
			body := func(key, phone, msg string) string {
				b, err := json.Marshal(SubmitInvitationFeedbackJSONRequestBody{FeedbackKey: key, Phone: phone, Message: msg})
				must(t, err)
				return string(b)
			}
			post := func(f *fixture, cookie, body string) *httptest.ResponseRecorder {
				r := httptest.NewRequest("POST", endpoint, strings.NewReader(body))
				r.Header.Set("X-Rodnik", "1")
				r.Header.Set("Content-Type", "application/json")
				if cookie != "" {
					r.AddCookie(&http.Cookie{Name: sessionCookie, Value: cookie})
				}
				w := httptest.NewRecorder()
				f.mux.ServeHTTP(w, r)
				return w
			}
			check := func(w *httptest.ResponseRecorder, status int) {
				t.Helper()
				if w.Code != status || w.Body.Len() != 0 || len(w.Result().Cookies()) != 0 {
					t.Fatalf("feedback HTTP %d want %d; unexpected data checked", w.Code, status)
				}
			}
			pairA := body(keyA, "+000 111", "<b>Первое</b>\nстрока")
			pairB := body(keyB, "+000 222", "Второе")
			// Capture no response body, then retry identical exact pair pre-login.
			check(post(a, "", pairA), 204)
			check(post(a, "", pairA), 204)
			check(post(a, "phone", pairB), 204)
			check(post(a, "tablet", pairB), 204)
			check(post(a, "", body(keyA, "+000 333", "замена")), 409)
			check(post(a, "", body("1", "+000 333", "ID вместо ключа")), 403)
			check(post(a, "", body("fixture-invitation-token", "+000 333", "не ключ обращения")), 403)
			check(post(b, "", pairA), 403)
			read := httptest.NewRecorder()
			a.mux.ServeHTTP(read, httptest.NewRequest("GET", endpoint, nil))
			if read.Code == 200 || strings.Contains(read.Body.String(), "+000") || strings.Contains(read.Body.String(), "Первое") {
				t.Fatal("feedback read exposed data")
			}
			// Unknown/closed attempt has no feedback capability.
			a.request(t, "/api/access/invitation-issues", `{"step":"close","reason":"closed"}`, "1", 204)
			start := make(chan struct{})
			out := make(chan *httptest.ResponseRecorder, 2)
			for _, v := range []struct{ phone, msg string }{{"+000 444", "race a"}, {"+000 555", "race b"}} {
				payload := body(keyRace, v.phone, v.msg)
				go func() { <-start; out <- post(a, "", payload) }()
			}
			close(start)
			one, two := <-out, <-out
			if !((one.Code == 204 && two.Code == 409) || (one.Code == 409 && two.Code == 204)) {
				t.Fatal("concurrent writes did not serialize")
			}
			var savedPhone, savedMsg string
			must(t, db.QueryRow("SELECT feedback_phone,feedback_message FROM invitation_issues WHERE feedback_key_hash=$1", digest(keyRace)).Scan(&savedPhone, &savedMsg))
			if !((savedPhone == "+000 444" && savedMsg == "race a") || (savedPhone == "+000 555" && savedMsg == "race b")) {
				t.Fatal("mixed pair")
			}
			check(post(a, "", body(keyRace, savedPhone, savedMsg)), 204)
			var accounts, sessions, bindings int
			must(t, db.QueryRow("SELECT (SELECT count(*) FROM accounts),(SELECT count(*) FROM account_sessions),(SELECT count(*) FROM tree_bindings)").Scan(&accounts, &sessions, &bindings))
			if accounts != 2 || sessions != 3 || bindings != 0 {
				t.Fatal("feedback modified authorization")
			}
			fresh, err := testpostgres.Open(dir)
			if err != nil {
				return err
			}
			defer fresh.Close()
			var p, m sql.NullString
			must(t, fresh.QueryRow("SELECT feedback_phone,feedback_message FROM invitation_issues WHERE feedback_key_hash=sha256('old-fixture'::bytea)").Scan(&p, &m))
			if p.Valid || m.Valid {
				t.Fatal("migration invented feedback")
			}
			for _, v := range []struct{ key, p, m string }{{keyA, "+000 111", "<b>Первое</b>\nстрока"}, {keyB, "+000 222", "Второе"}} {
				must(t, fresh.QueryRow("SELECT feedback_phone,feedback_message FROM invitation_issues WHERE feedback_key_hash=$1", digest(v.key)).Scan(&p, &m))
				if !p.Valid || !m.Valid || p.String != v.p || m.String != v.m {
					t.Fatal("persisted pair mismatch")
				}
			}
			get := func(f *fixture, key string, want int) InvitationIssuePage {
				r := httptest.NewRequest("GET", "/api/access/admin/invitation-issues", nil)
				if key != "" {
					r.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
				}
				w := httptest.NewRecorder()
				f.mux.ServeHTTP(w, r)
				if w.Code != want {
					t.Fatalf("admin HTTP %d want %d", w.Code, want)
				}
				var result InvitationIssuePage
				if want != 200 {
					if w.Body.Len() != 0 {
						t.Fatal("contact leaked")
					}
				} else {
					must(t, json.Unmarshal(w.Body.Bytes(), &result))
				}
				return result
			}
			get(a, "", 401)
			get(a, "phone", 403)
			get(a, foreign, 401)
			get(b, admin, 401)
			page := get(a, admin, 200)
			pairs := 0
			for _, i := range page.Issues {
				if i.Phone == nil || i.Message == nil {
					continue
				}
				if (*i.Phone == "+000 111" && *i.Message == "<b>Первое</b>\nстрока" && i.AccountId == nil) || (*i.Phone == "+000 222" && *i.Message == "Второе" && i.AccountId != nil && *i.AccountId == "1") || (*i.Phone == savedPhone && *i.Message == savedMsg) {
					pairs++
				}
			}
			if pairs != 3 {
				t.Fatal("journal pairs not visible to admin")
			}
			if get(b, foreign, 200).Total != 0 {
				t.Fatal("foreign environment mixed")
			}
			a.service.now = func() time.Time { return expires(initial).Add(time.Second) }
			get(a, admin, 401)
			return nil
		})
	}))
}
