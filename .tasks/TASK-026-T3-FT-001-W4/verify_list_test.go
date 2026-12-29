package access

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strconv"
	"testing"
	"time"

	"rodnik/internal/testpostgres"
)

func TestVerifyList026(t *testing.T) {
	var dirs []string
	must(t, testpostgres.WithCluster(func(stage string) error {
		return testpostgres.WithCluster(func(prod string) error {
			dirs = []string{stage, prod}
			t.Run("interleaved and isolated", func(t *testing.T) {
				a, b := countsSite(t, stage), countsSite(t, prod)
				b.service.adminLogin = a.service.adminLogin
				admin, other := countsAdmin(t, a), countsAdmin(t, b)
				snapshot := func(f *fixture) string {
					var state string
					must(t, f.service.db.QueryRow(`SELECT json_build_array(
      (SELECT json_agg(a ORDER BY id) FROM accounts a),
      (SELECT json_agg(s ORDER BY session_hash) FROM account_sessions s),
      (SELECT json_agg(s ORDER BY session_hash) FROM admin_sessions s)
      )::text`).Scan(&state))
					return state
				}
				get := func(f *fixture, key, query string, status int) map[string]any {
					t.Helper()
					before := snapshot(f)
					r := httptest.NewRequest("GET", "/api/access/admin/accounts?"+query, nil)
					if key != "" {
						r.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
					}
					w := httptest.NewRecorder()
					f.mux.ServeHTTP(w, r)
					if snapshot(f) != before || w.Code != status || w.Header().Get("Cache-Control") != "no-store" || len(w.Result().Cookies()) != 0 {
						t.Fatalf("%s: got %d want %d, check state and headers", query, w.Code, status)
					}
					if status != 200 {
						if w.Body.Len() != 0 {
							t.Fatal("body on denial")
						}
						t.Log(query, status, "empty, unchanged")
						return nil
					}
					var page map[string]any
					must(t, json.Unmarshal(w.Body.Bytes(), &page))
					return page
				}
				check := func(f *fixture, key, group string, n int) {
					t.Helper()
					rows, err := f.service.db.Query("SELECT id,last_heartbeat_at FROM accounts ORDER BY id")
					must(t, err)
					defer rows.Close()
					want := []any{}
					for rows.Next() {
						var id int64
						var at *time.Time
						must(t, rows.Scan(&id, &at))
						if group == "online" && (at == nil || !at.Add(6*time.Minute).After(f.now)) {
							continue
						}
						var beat any
						if at != nil {
							beat = at.UTC().Format(time.RFC3339Nano)
						}
						want = append(want, map[string]any{"id": strconv.FormatInt(id, 10), "lastHeartbeatAt": beat})
					}
					must(t, rows.Err())
					if len(want) != n {
						t.Fatalf("%s got %d db rows, expected %d", group, len(want), n)
					}
					var sizes []int
					for i := 1; i <= (n+49)/50+1; i++ {
						query := "group=" + group
						if i > 1 {
							query += fmt.Sprintf("&page=%d", i)
						}
						got := get(f, key, query, 200)
						items := want[min((i-1)*50, n):min(i*50, n)]
						if !reflect.DeepEqual(got, map[string]any{"accounts": items, "page": float64(i), "total": float64(n)}) {
							t.Fatalf("%s differs from database", query)
						}
						sizes = append(sizes, len(items))
					}
					t.Log(group, n, sizes, "all page fields, IDs, beats and state matched")
				}
				check(a, admin, "online", 0)
				check(a, admin, "registered", 0)
				seedCounts(t, a.service.db, 101)
				_, err := a.service.db.Exec("UPDATE accounts SET last_heartbeat_at=CASE WHEN id%2=0 THEN $1::timestamptz WHEN id=101 THEN $2::timestamptz WHEN id=99 THEN $3::timestamptz END", initial, initial.Add(-360*time.Second+time.Microsecond), initial.Add(-360*time.Second))
				must(t, err)
				_, err = b.service.db.Exec("ALTER TABLE accounts ALTER COLUMN id RESTART WITH 9007199254740993")
				must(t, err)
				seedCounts(t, b.service.db, 1)
				check(a, admin, "registered", 101)
				check(a, admin, "online", 51)
				check(b, other, "registered", 1)
				check(b, other, "online", 0)
				a.now = initial.Add(time.Microsecond)
				check(a, admin, "online", 50)
				const query = "group=online&page=2"
				get(a, admin, "group=online&group=registered", 400)
				get(a, admin, "group=online&page=0", 400)
				get(a, "", query, 401)
				get(a, "desktop", query, 403)
				get(a, other, query, 401)
				get(b, admin, query, 401)
				a.now = initial
				get(a, admin, "group=online", 200)
				a.request(t, "/api/access/logout", "", "1", 204, &http.Cookie{Name: sessionCookie, Value: admin})
				get(a, admin, query, 401)
				b.now = time.Date(2028, 2, 29, 12, 30, 0, 0, time.UTC)
				get(b, other, "group=registered", 401)
			})
			return nil
		})
	}))
	for _, dir := range dirs {
		if _, err := os.Stat(dir); !os.IsNotExist(err) {
			t.Fatal("cluster remains")
		}
	}
	t.Log("both disposable DBs removed")
}
