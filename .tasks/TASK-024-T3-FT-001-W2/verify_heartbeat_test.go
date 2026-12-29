package access

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func TestVerifyHeartbeat(t *testing.T) {
	for _, offset := range []int64{7000, 9000} {
		socket := ""
		must(t, testpostgres.WithCluster(func(dir string) error {
			socket = dir
			db, err := testpostgres.Open(dir)
			if err != nil {
				return err
			}
			defer db.Close()
			ctx := t.Context()
			q := New(db)
			if offset == 7000 {
				must(t, goose.UpTo(db, "../migrations", 3))
			} else {
				must(t, goose.Up(db, "../migrations"))
			}
			a, err := q.RegisterAccount(ctx, offset)
			must(t, err)
			b, err := q.RegisterAccount(ctx, offset+1)
			must(t, err)
			for i, id := range []int64{a, a, b} {
				hash := digest(fmt.Sprint(i))
				must(t, q.RememberDevice(ctx, RememberDeviceParams{AccountID: id, DeviceHash: hash, FirstLogin: initial}))
				must(t, q.IssueSession(ctx, IssueSessionParams{SessionHash: hash, AccountID: id, DeviceHash: hash, SignedInAt: initial, ExpiresAt: initial.Add(time.Hour)}))
			}
			must(t, goose.Up(db, "../migrations"))
			earlier, later := setup(t, db, client), setup(t, db, client)
			earlier.now = initial.Add(300 * time.Second)
			later.now = initial.Add(600 * time.Second)
			request := func(f *fixture, key, header, auth, method string) int {
				r := httptest.NewRequest(method, "/api/access/heartbeat?accountId=2&time=2099", strings.NewReader(`{"accountId":2,"time":"2099-01-01"}`))
				r.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
				r.Header.Set("Content-Type", "application/json")
				r.Header.Set("X-Rodnik", header)
				r.Header.Set("Authorization", auth)
				w := httptest.NewRecorder()
				f.mux.ServeHTTP(w, r)
				if len(w.Result().Cookies()) > 0 || (w.Code != 405 && w.Body.Len() != 0) {
					return -1
				}
				return w.Code
			}
			check := func(f *fixture, key, header, auth, method string, want int) {
				t.Helper()
				if got := request(f, key, header, auth, method); got != want {
					t.Fatalf("status %d expected %d", got, want)
				}
			}
			count := func(query string, want int, args ...any) {
				t.Helper()
				var got int
				must(t, db.QueryRow(query, args...).Scan(&got))
				if got != want {
					t.Fatalf("%s got %d want %d", query, got, want)
				}
			}
			count("SELECT count(*) FROM accounts WHERE last_heartbeat_at IS NULL", 2)
			check(earlier, "2", "1", "", "POST", 204)
			count("SELECT count(*) FROM accounts WHERE id=$1 AND last_heartbeat_at IS NULL", 1, a)
			release := make(chan struct{})
			out := make(chan int, 2)
			for i, f := range []*fixture{earlier, later} {
				go func() { <-release; out <- request(f, fmt.Sprint(i), "1", "", "POST") }()
			}
			close(release)
			for range 2 {
				if got := <-out; got != 204 {
					t.Fatalf("concurrent POST %d", got)
				}
			}
			check(earlier, "0", "1", "", "POST", 204)
			verify := func() {
				count("SELECT count(*) FROM accounts WHERE id=$1 AND telegram_id=$2 AND last_heartbeat_at=$3", 1, a, offset, initial.Add(600*time.Second))
				count("SELECT count(*) FROM accounts WHERE id=$1 AND telegram_id=$2 AND last_heartbeat_at=$3", 1, b, offset+1, initial.Add(300*time.Second))
				count("SELECT count(*) FROM account_sessions WHERE expires_at=$1 AND signed_in_at=$2", 3, initial.Add(time.Hour), initial)
			}
			verify()
			later.now = initial.Add(700 * time.Second)
			check(later, "0", "1", "", "GET", 405)
			check(later, "1", "0", "", "POST", 403)
			check(later, "1", "1", "Bearer synthetic", "POST", 401)
			check(later, "unknown", "1", "", "POST", 401)
			n, err := q.SignOut(ctx, SignOutParams{NowAt: later.now, SessionHash: digest("0")})
			must(t, err)
			if n != 1 {
				t.Fatal("not revoked")
			}
			check(later, "0", "1", "", "POST", 401)
			later.now = initial.Add(time.Hour)
			check(later, "1", "1", "", "POST", 401)
			verify()
			must(t, goose.Up(db, "../migrations"))
			verify()
			t.Logf("dataset %d: concurrent 204s + replay, A=600s B=300s, GET 405 / header 403 / mixed, unknown, revoked, expired 401. Original deadlines preserved.", offset)
			return nil
		}))
		if _, err := os.Stat(socket); !os.IsNotExist(err) {
			t.Fatal("cleanup")
		}
		t.Log("cluster removed", socket)
	}
}
