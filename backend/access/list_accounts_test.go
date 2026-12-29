package access

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strconv"
	"testing"
	"time"

	"rodnik/internal/testpostgres"
)

func seedList(t *testing.T, f *fixture, n int) {
	seedCounts(t, f.service.db, n)
	_, err := f.service.db.Exec("UPDATE accounts SET last_heartbeat_at = CASE WHEN id % 2 = 1 THEN $1::timestamptz WHEN id = 2 THEN $2::timestamptz END", initial.Add(-359*time.Second), initial.Add(-360*time.Second))
	must(t, err)
}

func TestListsFT001AC020(t *testing.T) {
	must(t, testpostgres.WithCluster(func(stage string) error {
		return testpostgres.WithCluster(func(prod string) error {
			t.Run("lists", func(t *testing.T) {
				a, b := countsSite(t, stage), countsSite(t, prod)
				admin, other := countsAdmin(t, a), countsAdmin(t, b)
				get := func(f *fixture, key, query string, status int, want map[string]any) {
					t.Helper()
					r := httptest.NewRequest("GET", "/api/access/admin/accounts?"+query, nil)
					if key != "" {
						r.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
					}
					w := httptest.NewRecorder()
					f.mux.ServeHTTP(w, r)
					t.Log(query, w.Code, w.Body.String())
					if w.Code != status || w.Header().Get("Cache-Control") != "no-store" {
						t.Fatalf("want %d no-store", status)
					}
					if status != 200 {
						if w.Body.Len() != 0 {
							t.Fatal("data on denial")
						}
						return
					}
					var got map[string]any
					must(t, json.Unmarshal(w.Body.Bytes(), &got))
					if !reflect.DeepEqual(got, want) {
						t.Fatal("expected", want)
					}
				}
				check := func(f *fixture, key, group string, page int) {
					t.Helper()
					rows, err := f.service.db.Query("SELECT id,last_heartbeat_at FROM accounts ORDER BY id")
					must(t, err)
					defer rows.Close()
					items := []any{}
					total := 0
					for rows.Next() {
						var id int64
						var beat *time.Time
						must(t, rows.Scan(&id, &beat))
						if group == "online" && (beat == nil || f.now.Sub(*beat) >= 6*time.Minute) {
							continue
						}
						if total/50 == page-1 {
							var at any
							if beat != nil {
								at = beat.UTC().Format(time.RFC3339Nano)
							}
							items = append(items, map[string]any{"id": strconv.FormatInt(id, 10), "lastHeartbeatAt": at})
						}
						total++
					}
					must(t, rows.Err())
					query := "group=" + group
					if page != 1 {
						query += fmt.Sprintf("&page=%d", page)
					}
					get(f, key, query, 200, map[string]any{"page": float64(page), "total": float64(total), "accounts": items})
				}
				check(a, admin, "registered", 1)
				seedList(t, a, 101)
				seedList(t, b, 1)
				for _, group := range []string{"online", "registered"} {
					for page := 1; page <= 4; page++ {
						check(a, admin, group, page)
					}
					check(b, other, group, 1)
				}
				get(a, admin, "group=registered&page=368934881474191034", 200, map[string]any{
					"accounts": []any{}, "page": float64(368934881474191034), "total": float64(101),
				})
				a.now = initial.Add(time.Second)
				check(a, admin, "online", 1)
				a.now = initial
				for _, bad := range []string{"", "group=unknown", "group=online&page=0", "group=registered&page=-1", "group=registered&page=1.5", "group=online&page=", "group=online&page=x", "group=online&page=1&page=2"} {
					get(a, admin, bad, 400, nil)
				}
				const next = "group=registered&page=2"
				get(a, "", next, 401, nil)
				get(a, "phone", next, 403, nil)
				get(a, other, next, 401, nil)
				get(b, admin, next, 401, nil)
				_, err := a.service.db.Exec("UPDATE accounts SET last_heartbeat_at=NULL WHERE id=101")
				must(t, err)
				check(a, admin, "online", 1)
				check(a, admin, "online", 2)
				check(a, admin, "registered", 1)
				a.request(t, "/api/access/logout", "", "1", 204, &http.Cookie{Name: sessionCookie, Value: admin})
				get(a, admin, next, 401, nil)
				check(a, countsAdmin(t, a), "registered", 3)
			})
			return nil
		})
	}))
}
