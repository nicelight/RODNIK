package main

import (
	"crypto/rand"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func TestVerifyAdminIsolation(t *testing.T) {
	var dir string
	err := testpostgres.WithCluster(func(d string) error {
		dir = d
		db, err := testpostgres.Open(d)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.UpTo(db, "../../migrations", 2); err != nil {
			return err
		}
		if err = seedSessions(db); err != nil {
			return err
		}
		login, pass := rand.Text(), rand.Text()
		site := func(secret string) http.Handler {
			t.Setenv("ADMIN_LOGIN", login)
			t.Setenv("ADMIN_PASSWORD", secret)
			return stageRoutes(db, t.TempDir())
		}
		h := site(pass)
		treeRequest(t, h, "mobile", "POST", "/api/tree", `{"name":"Тест"}`, 200)
		tree := treeRequest(t, h, "mobile", "GET", "/api/tree", "", 200)
		snapshot := func() string {
			var result string
			if err := db.QueryRow(`SELECT jsonb_build_array(
         (SELECT jsonb_agg(x ORDER BY id) FROM accounts x),
         (SELECT jsonb_agg(x ORDER BY session_hash) FROM account_sessions x),
         (SELECT jsonb_agg(x ORDER BY account_id) FROM account_devices x),
         (SELECT jsonb_agg(x) FROM tree_memberships x),
         (SELECT jsonb_agg(x) FROM tree_bindings x),
         (SELECT jsonb_agg(x) FROM cards x))::text`).Scan(&result); err != nil {
				t.Fatal(err)
			}
			return result
		}
		before := snapshot()
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		call := func(label, path, body, key, header string, want int) map[string]string {
			method := "GET"
			if body != "" {
				method = "POST"
			}
			r := httptest.NewRequest(method, path, strings.NewReader(body))
			r.Header.Set("Content-Type", "application/json")
			if header != "" {
				r.Header.Set("X-Rodnik", header)
			}
			if key != "" {
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			t.Log(label, method, path, w.Code)
			if w.Code != want || w.Body.Len() != 0 || (want >= 400 && len(w.Header().Values("Set-Cookie")) != 0) {
				t.Fatalf("expected %d, no response data and no cookie on refusal", want)
			}
			result := map[string]string{}
			for _, c := range w.Result().Cookies() {
				if c.Domain != "" || c.Path != "/" || !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.MaxAge == 0 {
					t.Fatal("cookie attributes")
				}
				if c.MaxAge > 0 {
					result[c.Name] = c.Value
				} else {
					result[c.Name] = "deleted"
				}
			}
			return result
		}
		pair := fmt.Sprintf(`{"login":%q,"password":%q}`, login, pass)
		call("member", adminPath, "", "mobile", "", 403)
		call("no header", adminPath, pair, "mobile", "", 403)
		call("wrong header", adminPath, pair, "", "0", 403)
		call("bad pair", adminPath, strings.Replace(pair, pass, rand.Text(), 1), "mobile", "1", 401)
		call("missing field", adminPath, "{}", "", "1", 400)
		var n int
		if err = db.QueryRow("SELECT count(*) FROM admin_sessions").Scan(&n); err != nil || n != 0 || snapshot() != before {
			t.Fatal("mutation on refusal or upgrade")
		}
		c := call("admin", adminPath, pair, "", "1", 204)
		const session = "__Host-rodnik-session"
		const device = "__Host-rodnik-device"
		key := c[session]
		if key == "" || c[device] == "" || c[device] == key {
			t.Fatal("requires two distinct cookies")
		}
		call("device alone", adminPath, "", c[device], "", 401)
		call("admin cannot write tree", "/api/tree", `{"name":"Тест"}`, key, "1", 401)
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		h = site("")
		call("no config", adminPath, "", key, "", 401)
		h = site(pass)
		call("after restart", adminPath, "", key, "", 204)
		call("logout without header", "/api/access/logout", "{}", key, "", 403)
		call("after rejected logout", adminPath, "", key, "", 204)
		c = call("logout", "/api/access/logout", "{}", key, "1", 204)
		if c[session] != "deleted" || c[device] != "" {
			t.Fatal("invalid logout cookie change")
		}
		call("revoked", adminPath, "", key, "", 401)
		var ok bool
		err = db.QueryRow(`SELECT count(*)=1 AND bool_and(revoked_at IS NOT NULL AND expires_at=signed_in_at + interval '3 months') FROM admin_sessions`).Scan(&ok)
		if err != nil || !ok || before != snapshot() || tree != treeRequest(t, h, "mobile", "GET", "/api/tree", "", 200) {
			t.Fatal("expiry, revocation or family persistence")
		}
		t.Log("One revoked 3-month session, original family records and access preserved")
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(dir); !os.IsNotExist(err) {
		t.Fatal("cluster cleanup")
	}
	t.Log("cluster removed")
}
