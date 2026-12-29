package access

import (
	"crypto/rand"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func TestRedAdminSessions(t *testing.T) {
	var dir string
	must(t, testpostgres.WithCluster(func(d string) error {
		dir = d
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.Up(db, "../migrations"); err != nil {
			return err
		}
		f := setup(t, db, "")
		f.service.adminLogin, f.service.adminPassword = rand.Text(), rand.Text()
		body := fmt.Sprintf(`{"login":%q,"password":%q}`, f.service.adminLogin, f.service.adminPassword)
		const admin = "/api/access/admin"
		check := func(c *http.Cookie, want int) {
			t.Helper()
			r := httptest.NewRequest("GET", admin, nil)
			r.AddCookie(c)
			w := httptest.NewRecorder()
			f.mux.ServeHTTP(w, r)
			if w.Code != want || w.Body.Len() != 0 || w.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("GET admin = %d, expected %d and no cache", w.Code, want)
			}
		}
		first := issued(t, f.request(t, admin, body, "1", 204), sessionCookie)
		second := issued(t, f.request(t, admin, body, "1", 204), sessionCookie)
		if first.Value == second.Value {
			t.Fatal("reused session")
		}
		check(first, 204)
		check(second, 204)
		codes := make(chan int, 2)
		for range 2 {
			go func() {
				r := httptest.NewRequest("POST", "/api/access/logout", nil)
				r.AddCookie(first)
				r.Header.Set("X-Rodnik", "1")
				w := httptest.NewRecorder()
				f.mux.ServeHTTP(w, r)
				codes <- w.Code
			}()
		}
		a, b := <-codes, <-codes
		if !(a == 204 && b == 401 || a == 401 && b == 204) {
			t.Fatalf("logout %d, %d", a, b)
		}
		check(first, 401)
		check(second, 204)
		t.Log("Concurrent logout 204 + 401, revoked session denied, other session active")
		boundary := time.Date(2028, 2, 29, 12, 30, 0, 0, time.UTC)
		f.now = boundary.Add(-time.Microsecond)
		check(second, 204)
		f.now = boundary
		check(second, 401)
		var sessions, revoked, accounts int
		var valid bool
		must(t, db.QueryRow("SELECT count(*), count(revoked_at), bool_and(expires_at=$1), (SELECT count(*) FROM accounts) FROM admin_sessions", boundary).Scan(&sessions, &revoked, &valid, &accounts))
		if sessions != 2 || revoked != 1 || !valid || accounts != 0 {
			t.Fatal("persisted state")
		}
		t.Log("2027-11-30 to 2028-02-29, one microsecond before expiry 204, at expiry 401, both expiry dates unchanged, one revocation, zero accounts")
		return nil
	}))
	if _, err := os.Stat(dir); !os.IsNotExist(err) {
		t.Fatal("cluster cleanup")
	}
	t.Log("cluster removed")
}
