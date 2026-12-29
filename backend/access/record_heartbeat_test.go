package access

import (
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func TestHeartbeatFT001AC018(t *testing.T) {
	must(t, testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		db.SetMaxOpenConns(1)
		must(t, goose.UpTo(db, "../migrations", 3))
		q := New(db)
		ctx := t.Context()
		id, err := q.RegisterAccount(ctx, userID)
		must(t, err)
		_, err = q.RegisterAccount(ctx, userID+1)
		must(t, err)
		f := setup(t, db, client)
		session := func(key string) *http.Cookie {
			hash := digest(key)
			must(t, q.RememberDevice(ctx, RememberDeviceParams{AccountID: id, DeviceHash: hash, FirstLogin: initial}))
			must(t, q.IssueSession(ctx, IssueSessionParams{SessionHash: hash, AccountID: id, DeviceHash: hash, SignedInAt: initial, ExpiresAt: initial.Add(time.Hour)}))
			return &http.Cookie{Name: sessionCookie, Value: key}
		}
		first, second := session("one"), session("two")
		must(t, goose.Up(db, "../migrations"))
		const path = "/api/access/heartbeat"
		post := func(c *http.Cookie) {
			w := f.request(t, path, "", "1", 204, c)
			if len(w.Result().Cookies()) != 0 || w.Body.Len() != 0 {
				t.Fatal("unexpected response")
			}
		}
		_, err = db.Exec("SET log_parameter_max_length = 0; SET log_statement = 'all'")
		must(t, err)
		post(first)
		post(second)
		_, err = db.Exec("SET log_statement = 'none'")
		must(t, err)
		log, err := os.ReadFile(filepath.Join(dir, "postgres.log"))
		must(t, err)
		if strings.Count(string(log), "UPDATE accounts") != 2 {
			t.Fatal("expected two account updates")
		}
		for _, line := range strings.Split(string(log), "\n") {
			if strings.Contains(line, "execute ") || strings.Contains(line, "UPDATE accounts") || strings.HasPrefix(line, "\t") {
				t.Log(line)
			}
		}
		check := func(expected time.Time) {
			t.Helper()
			var at time.Time
			var others int
			must(t, db.QueryRow("SELECT last_heartbeat_at FROM accounts WHERE id=$1", id).Scan(&at))
			must(t, db.QueryRow("SELECT count(*) FROM accounts WHERE telegram_id=$1 AND last_heartbeat_at IS NULL", userID+1).Scan(&others))
			if !at.Equal(expected) || others != 1 {
				t.Fatal(at, others)
			}
			t.Log("owner", id, "last", at, "other unchanged")
		}
		check(initial)
		f.now = initial.Add(5 * time.Minute)
		f.request(t, path+"?accountId=2", `{"id":2,"time":"2099-01-01"}`, "1", 204, second)
		accepted := f.now
		check(accepted)
		f.now = initial
		post(first)
		check(accepted)
		f.now = initial.Add(10 * time.Minute)
		f.request(t, path, "", "", 403, first)
		f.request(t, path, "", "1", 401)
		admin := &http.Cookie{Name: sessionCookie, Value: "admin"}
		must(t, q.IssueAdminSession(ctx, IssueAdminSessionParams{SessionHash: digest(admin.Value), DeviceHash: digest("test"), SignedInAt: initial, ExpiresAt: initial.Add(time.Hour)}))
		f.request(t, path, "", "1", 401, admin)
		f.request(t, "/api/access/logout", "", "1", 204, first)
		f.request(t, path, "", "1", 401, first)
		f.now = initial.Add(time.Hour)
		f.request(t, path, "", "1", 401, second)
		t.Log("missing header 403; no cookie, admin, revoked and expired at original deadline 401")
		check(accepted)
		must(t, goose.Up(db, "../migrations"))
		binary, err := os.Executable()
		must(t, err)
		cmd := exec.Command(binary, "-test.run=^TestReadHeartbeatAfterRestart$", "-test.v")
		cmd.Env = append(os.Environ(), "RODNIK_HEARTBEAT_SOCKET="+dir)
		out, err := cmd.CombinedOutput()
		t.Log(string(out))
		must(t, err)
		return nil
	}))
}

func TestReadHeartbeatAfterRestart(t *testing.T) {
	dir := os.Getenv("RODNIK_HEARTBEAT_SOCKET")
	if dir == "" {
		return
	}
	db, err := testpostgres.Open(dir)
	must(t, err)
	defer db.Close()
	id, err := New(db).FindAccount(t.Context(), userID)
	must(t, err)
	var at time.Time
	must(t, db.QueryRow("SELECT last_heartbeat_at FROM accounts WHERE id=$1", id).Scan(&at))
	if !at.Equal(initial.Add(5 * time.Minute)) {
		t.Fatal(at)
	}
	t.Log("new Go process", id, at)
}
