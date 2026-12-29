package access

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"rodnik/internal/testpostgres"
	"testing"
	"time"
)

func TestRedCountsSessions(t *testing.T) {
	var dir string
	must(t, testpostgres.WithCluster(func(socket string) error {
		dir = socket
		t.Run("registration and logout over HTTP", func(t *testing.T) {
			f := countsSite(t, dir)
			login := func() *http.Cookie {
				b, err := json.Marshal(map[string]string{"login": f.service.adminLogin, "password": f.service.adminPassword})
				must(t, err)
				return issued(t, f.request(t, "/api/access/admin", string(b), "1", 204), sessionCookie)
			}
			a, b := login(), login()
			count := func(online, registered int) {
				calls := 0
				f.service.now = func() time.Time { calls++; return f.now }
				checkCounts(t, f, b.Value, 200, online, registered)
				if calls != 1 {
					t.Fatalf("server clock reads %d", calls)
				}
			}
			count(0, 0)
			user := func(first bool) *http.Cookie {
				w := f.request(t, base, "", "1", 200)
				attempt := issued(t, w, attemptCookie)
				var v struct{ Nonce string }
				must(t, json.Unmarshal(w.Body.Bytes(), &v))
				s := 204
				if first {
					s = 202
				}
				token := f.sign(t, v.Nonce, client, f.now.Add(time.Hour))
				w = f.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q}`, token), "1", s, attempt)
				if first {
					count(0, 0)
					w = f.request(t, base+"/register", fmt.Sprintf(`{"nonce":%q}`, v.Nonce), "1", 204, attempt)
				}
				return issued(t, w, sessionCookie)
			}
			first := user(true)
			count(0, 1)
			second := user(false)
			if first.Value == second.Value {
				t.Fatal("expected separate sessions")
			}
			count(0, 1)
			const beat = "/api/access/heartbeat"
			const logout = "/api/access/logout"
			f.request(t, beat, "", "1", 204, first)
			count(1, 1)
			f.now = initial.Add(300 * time.Second)
			f.request(t, beat, "", "1", 204, second)
			f.request(t, logout, "", "1", 204, first)
			f.request(t, logout, "", "1", 204, second)
			f.request(t, logout, "", "1", 204, a)
			checkCounts(t, f, a.Value, 401, 0, 0)
			checkCounts(t, f, second.Value, 401, 0, 0)
			f.now = initial.Add(659 * time.Second)
			f.request(t, beat, "", "1", 401, second)
			f.request(t, beat, "", "1", 401, b)
			count(1, 1)
			f.now = initial.Add(660 * time.Second)
			count(0, 1)
			id, err := New(f.service.db).FindAccount(t.Context(), userID)
			must(t, err)
			var at time.Time
			var n int
			must(t, f.service.db.QueryRow("SELECT last_heartbeat_at,(SELECT count(*) FROM account_sessions WHERE revoked_at IS NOT NULL AND account_id=accounts.id) FROM accounts WHERE id=$1", id).Scan(&at, &n))
			if !at.Equal(initial.Add(300*time.Second)) || n != 2 {
				t.Fatal(at, n)
			}
			t.Log("one server time per count, two user sessions revoked, last beat t=300s unchanged, second administrator active")
			f.service.adminPassword = ""
			checkCounts(t, f, b.Value, 401, 0, 0)
			t.Log("disabled administrator denied")
		})
		return nil
	}))
	if _, err := os.Stat(dir); !os.IsNotExist(err) {
		t.Fatal("cluster directory remains")
	}
	t.Log("temporary cluster removed")
}
