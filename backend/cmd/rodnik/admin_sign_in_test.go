package main

import (
	"crypto/rand"
	"database/sql"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

const adminPath = "/api/access/admin"

func TestAdminFT001AC017(t *testing.T) {
	err := testpostgres.WithCluster(func(stage string) error {
		return testpostgres.WithCluster(func(prod string) error {
			a, err := testpostgres.Open(stage)
			if err != nil {
				return err
			}
			defer a.Close()
			b, err := testpostgres.Open(prod)
			if err != nil {
				return err
			}
			defer b.Close()
			const migrations = "../../migrations"
			if err = goose.UpTo(a, migrations, 2); err != nil {
				return err
			}
			if err = seedSessions(a); err != nil {
				return err
			}
			for _, db := range []*sql.DB{a, b} {
				if err = migrateStage(db, migrations); err != nil {
					return err
				}
			}
			t.Run("local credentials", func(t *testing.T) { checkAdmin(t, a, b) })
			return nil
		})
	})
	if err != nil {
		t.Fatal(err)
	}
}

func checkAdmin(t *testing.T, a, b *sql.DB) {
	login, first, second := rand.Text(), rand.Text(), rand.Text()
	site := func(db *sql.DB, username, password string) http.Handler {
		t.Setenv("ADMIN_LOGIN", username)
		t.Setenv("ADMIN_PASSWORD", password)
		return stageRoutes(db, t.TempDir())
	}
	pair := func(name, pw string) string { return fmt.Sprintf(`{"login":%q,"password":%q}`, name, pw) }
	call := func(h http.Handler, label, path, body, key string, want int) string {
		t.Helper()
		method := "GET"
		if body != "" {
			method = "POST"
		}
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("X-Role", "admin")
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Rodnik", "1")
		if key != "" {
			r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		t.Logf("%s | %s %s | %d", label, method, path, w.Code)
		if w.Code != want || w.Body.Len() != 0 {
			t.Fatalf("expected %d without data", want)
		}
		for _, c := range w.Result().Cookies() {
			if want >= 400 || !c.Secure || !c.HttpOnly || c.Path != "/" || c.Domain != "" || c.SameSite != http.SameSiteLaxMode || c.MaxAge == 0 {
				t.Fatal("invalid cookie")
			}
			if c.Name == "__Host-rodnik-session" {
				return c.Value
			}
		}
		return ""
	}
	stage, prod := site(a, login, first), site(b, login, second)
	stageKey := call(stage, "stage", adminPath, pair(login, first), "", 204)
	prodKey := call(prod, "prod", adminPath, pair(login, second), "", 204)
	if stageKey == "" || prodKey == "" {
		t.Fatal("missing session")
	}

	call(stage, "anonymous", adminPath, "", "", 401)
	call(stage, "family + forged role", adminPath+"?role=admin", "", "mobile", 403)
	call(stage, "forged role", adminPath, `{"role":"admin"}`, "mobile", 400)
	call(stage, "wrong login", adminPath, pair(rand.Text(), first), "", 401)
	call(stage, "wrong password", adminPath, pair(login, rand.Text()), "", 401)
	call(stage, "prod password", adminPath, pair(login, second), "", 401)
	call(prod, "stage password", adminPath, pair(login, first), "", 401)
	call(stage, "prod cookie", adminPath, "", prodKey, 401)
	call(prod, "stage cookie", adminPath, "", stageKey, 401)
	call(site(a, "", first), "no login", adminPath, pair(login, first), "", 401)
	call(site(a, login, ""), "no password", adminPath, pair(login, first), "", 401)
	request(t, stage, "POST", adminPath, pair(login, first), "", 403)
	call(stage, "admin as family", "/api/access/session", "", stageKey, 401)
	call(stage, "admin tree", "/api/tree", "", stageKey, 401)
	call(prod, "prod valid", adminPath, "", prodKey, 204)
	if err := migrateStage(a, "../../migrations"); err != nil {
		t.Fatal(err)
	}
	stage = site(a, login, first)
	call(stage, "recreated handler", adminPath, "", stageKey, 204)
	call(stage, "logout", "/api/access/logout", "{}", stageKey, 204)
	call(stage, "revoked", adminPath, "", stageKey, 401)
	again := call(stage, "relogin", adminPath, pair(login, first), "", 204)
	call(stage, "new cookie", adminPath, "", again, 204)
	call(stage, "old cookie", adminPath, "", stageKey, 401)
	if _, err := a.Exec("UPDATE admin_sessions SET expires_at=now()"); err != nil {
		t.Fatal(err)
	}
	call(stage, "expired", adminPath, "", again, 401)
	for db, expected := range map[*sql.DB]int{a: 2, b: 0} {
		var users, members, bindings int
		if err := db.QueryRow("SELECT (SELECT count(*) FROM accounts),(SELECT count(*) FROM tree_memberships),(SELECT count(*) FROM tree_bindings)").Scan(&users, &members, &bindings); err != nil {
			t.Fatal(err)
		}
		t.Logf("accounts=%d, memberships=%d, bindings=%d", users, members, bindings)
		if users != expected || members != 0 || bindings != 0 {
			t.Fatal("family data changed")
		}
	}
}

// The browser harness runs from backend/access, with generated test credentials.
func TestAdminBrowser(t *testing.T) {
	if os.Getenv("RODNIK_BROWSER_TEST") != "admin" {
		return
	}
	goose.SetLogger(goose.NopLogger())
	db, err := testpostgres.Open(os.Getenv("RODNIK_TEST_SOCKET"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = migrateStage(db, "../migrations"); err != nil {
		t.Fatal(err)
	}
	h, err := initializeStage(db, "../../frontend/dist-stage", os.Getenv("STAGE_LOGINS"), os.Getenv("STAGE_PASSWORD"))
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewTLSServer(h)
	defer server.Close()
	fmt.Println(server.URL)
	if _, err = io.Copy(io.Discard, os.Stdin); err != nil {
		t.Fatal(err)
	}
}
