package access

import (
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func TestRedHeartbeatLogout(t *testing.T) {
	var socket string
	must(t, testpostgres.WithCluster(func(dir string) error {
		socket = dir
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		must(t, goose.Up(db, "../migrations"))
		f := setup(t, db, client)
		q, ctx := New(db), t.Context()
		id, err := q.RegisterAccount(ctx, userID)
		must(t, err)
		c := &http.Cookie{Name: sessionCookie, Value: "fictional"}
		hash := digest(c.Value)
		must(t, q.RememberDevice(ctx, RememberDeviceParams{AccountID: id, DeviceHash: hash, FirstLogin: initial}))
		deadline := initial.Add(time.Hour)
		must(t, q.IssueSession(ctx, IssueSessionParams{AccountID: id, SessionHash: hash, DeviceHash: hash, SignedInAt: initial, ExpiresAt: deadline}))
		const path = "/api/access/heartbeat"
		f.request(t, path, "", "1", 204, c)
		for _, commit := range []bool{false, true} {
			f.now = f.now.Add(5 * time.Minute)
			tx, err := db.BeginTx(ctx, nil)
			must(t, err)
			defer tx.Rollback()
			n, err := New(tx).SignOut(ctx, SignOutParams{SessionHash: hash, NowAt: f.now})
			must(t, err)
			if n != 1 {
				t.Fatal("session was not active")
			}
			r := httptest.NewRequest("POST", path, nil)
			r.Header.Set("X-Rodnik", "1")
			r.AddCookie(c)
			result := make(chan int, 1)
			go func() {
				w := httptest.NewRecorder()
				f.mux.ServeHTTP(w, r)
				result <- w.Code
			}()
			stop := time.Now().Add(5 * time.Second)
			for {
				var blocked bool
				must(t, db.QueryRow("SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%UPDATE accounts%' AND pid <> pg_backend_pid())").Scan(&blocked))
				if blocked {
					break
				}
				if time.Now().After(stop) {
					t.Fatal("no waiting heartbeat")
				}
				time.Sleep(5 * time.Millisecond)
			}
			want := 204
			if commit {
				must(t, tx.Commit())
				want = 401
			} else {
				must(t, tx.Rollback())
			}
			code := <-result
			if code != want {
				t.Fatalf("HTTP %d, want %d", code, want)
			}
			f.request(t, "/api/access/session", "", "", want, c)
			var stamp, expiresAt time.Time
			var revoked bool
			must(t, db.QueryRow("SELECT last_heartbeat_at, expires_at, revoked_at IS NOT NULL FROM accounts JOIN account_sessions ON account_id=id WHERE session_hash=$1", hash).Scan(&stamp, &expiresAt, &revoked))
			if !stamp.Equal(initial.Add(5*time.Minute)) || !deadline.Equal(expiresAt) || revoked != commit {
				t.Fatal(stamp, expiresAt, revoked)
			}
			t.Logf("observed lock wait, logout commit=%t, POST and GET=%d, last=+%s, expires=+%s, revoked=%t", commit, code, stamp.Sub(initial), expiresAt.Sub(initial), revoked)
		}
		return nil
	}))
	if _, err := os.Stat(socket); !os.IsNotExist(err) {
		t.Fatal("cluster cleanup")
	}
	t.Log("disposable cluster removed")
}
