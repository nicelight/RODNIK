package access

import (
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"rodnik/internal/testpostgres"
)

func TestVerifyCounts025(t *testing.T) {
	var dirs []string
	must(t, testpostgres.WithCluster(func(stage string) error {
		return testpostgres.WithCluster(func(prod string) error {
			dirs = []string{stage, prod}
			t.Run("fixed clock and isolated admins", func(t *testing.T) {
				a, b := countsSite(t, stage), countsSite(t, prod)
				b.service.adminLogin = a.service.adminLogin
				key, other := countsAdmin(t, a), countsAdmin(t, b)
				checkCounts(t, a, key, 200, 0, 0)
				seedCounts(t, a.service.db, 3)
				seedCounts(t, b.service.db, 4)
				beat := func(f *fixture, device string) {
					f.request(t, "/api/access/heartbeat", "", "1", 204, &http.Cookie{Name: sessionCookie, Value: device})
				}
				beat(b, "tablet")
				beat(a, "desktop")
				beat(a, "phone")
				a.now = initial.Add(30 * time.Second)
				beat(a, "tablet")
				snapshot := func() string {
					var state string
					must(t, a.service.db.QueryRow(`SELECT json_build_array(
       (SELECT json_agg(a ORDER BY id) FROM accounts a),
       (SELECT json_agg(u ORDER BY session_hash) FROM account_sessions u),
       (SELECT json_agg(s ORDER BY session_hash) FROM admin_sessions s)
     )::text`).Scan(&state))
					return state
				}
				before := snapshot()
				a.now = initial.Add(360*time.Second - time.Microsecond)
				checkCounts(t, a, key, 200, 2, 3)
				a.now = initial.Add(360 * time.Second)
				checkCounts(t, a, key, 200, 1, 3)
				checkCounts(t, b, other, 200, 1, 4)
				checkCounts(t, a, other, 401, 0, 0)
				checkCounts(t, b, key, 401, 0, 0)
				checkCounts(t, a, "phone", 403, 0, 0)
				checkCounts(t, a, "", 401, 0, 0)
				r := httptest.NewRequest("GET", "/api/access/admin/counts", nil)
				r.Header.Set("Authorization", "Bearer test")
				r.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
				w := httptest.NewRecorder()
				a.mux.ServeHTTP(w, r)
				if w.Code != 401 || w.Body.Len() != 0 {
					t.Fatal("mixed channel denial")
				}
				if before != snapshot() {
					t.Fatal("GET changed state")
				}
				t.Log("mixed channels 401 empty, accounts and both session tables unchanged")
				beat(a, "phone")
				checkCounts(t, a, key, 200, 2, 3)
				before = snapshot()
				a.now = time.Date(2028, 2, 29, 12, 30, 0, 0, time.UTC)
				checkCounts(t, a, key, 401, 0, 0)
				if before != snapshot() {
					t.Fatal("expired session mutated database")
				}
				t.Log("expired at calendar boundary, no changes")
			})
			return nil
		})
	}))
	for _, dir := range dirs {
		if _, err := os.Stat(dir); !os.IsNotExist(err) {
			t.Fatal("cleanup")
		}
	}
	t.Log("both temporary clusters removed")
}
