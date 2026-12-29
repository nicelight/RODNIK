package access

import (
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"reflect"
	"strconv"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func countsSite(t *testing.T, dir string) *fixture {
	db, err := testpostgres.Open(dir)
	must(t, err)
	t.Cleanup(func() { db.Close() })
	must(t, goose.Up(db, "../migrations"))
	f := setup(t, db, client)
	f.service.adminLogin, f.service.adminPassword = rand.Text(), rand.Text()
	return f
}

// Two devices for the first account, one for the second and no heartbeat for the third.
func seedCounts(t *testing.T, db *sql.DB, n int) {
	ctx, q := t.Context(), New(db)
	for i := 1; i <= n; i++ {
		id, err := q.RegisterAccount(ctx, int64(userID+i))
		must(t, err)
		for _, key := range map[int][]string{1: {"phone", "desktop"}, 2: {"tablet"}}[i] {
			hash := digest(key)
			must(t, q.RememberDevice(ctx, RememberDeviceParams{AccountID: id, DeviceHash: hash, FirstLogin: initial}))
			must(t, q.IssueSession(ctx, IssueSessionParams{SessionHash: hash, AccountID: id, DeviceHash: hash, SignedInAt: initial, ExpiresAt: initial.Add(time.Hour)}))
		}
	}
}

func countsAdmin(t *testing.T, f *fixture) string {
	s, err := f.service.signInAdmin(t.Context(), f.service.adminLogin, f.service.adminPassword)
	must(t, err)
	return s.key
}

func checkCounts(t *testing.T, f *fixture, key string, status, online, registered int) {
	t.Helper()
	r := httptest.NewRequest("GET", "/api/access/admin/counts", nil)
	if key != "" {
		r.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
	}
	w := httptest.NewRecorder()
	f.mux.ServeHTTP(w, r)
	t.Logf("t=%ds GET counts %d %s", int(f.now.Sub(initial).Seconds()), w.Code, w.Body.String())
	if w.Code != status || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("expected %d no-store", status)
	}
	if status != 200 {
		if w.Body.Len() != 0 {
			t.Fatal("data on denial")
		}
		return
	}
	var got map[string]int
	must(t, json.Unmarshal(w.Body.Bytes(), &got))
	if !reflect.DeepEqual(got, map[string]int{"online": online, "registered": registered}) {
		t.Fatalf("want %d / %d", online, registered)
	}
}

func TestCountsFT001AC019(t *testing.T) {
	must(t, testpostgres.WithCluster(func(stage string) error {
		return testpostgres.WithCluster(func(prod string) error {
			t.Run("two environments", func(t *testing.T) {
				a, b := countsSite(t, stage), countsSite(t, prod)
				admin, other := countsAdmin(t, a), countsAdmin(t, b)
				checkCounts(t, a, admin, 200, 0, 0)
				seedCounts(t, a.service.db, 3)
				seedCounts(t, b.service.db, 1)
				beat := func(key string) {
					a.request(t, "/api/access/heartbeat", "", "1", 204, &http.Cookie{Name: sessionCookie, Value: key})
				}
				beat("tablet")
				beat("phone")
				a.now = initial.Add(time.Second)
				beat("desktop")
				a.now = initial.Add(359 * time.Second)
				checkCounts(t, a, admin, 200, 2, 3)
				checkCounts(t, b, other, 200, 0, 1)
				checkCounts(t, a, "", 401, 0, 0)
				checkCounts(t, a, "phone", 403, 0, 0)
				checkCounts(t, a, other, 401, 0, 0)
				checkCounts(t, b, admin, 401, 0, 0)
				a.now = initial.Add(360 * time.Second)
				checkCounts(t, a, admin, 200, 1, 3)
				bin, err := os.Executable()
				must(t, err)
				cmd := exec.Command(bin, "-test.run=^TestCountsRestart$", "-test.v")
				cmd.Env = append(os.Environ(), "RODNIK_COUNTS_STAGE="+stage, "RODNIK_COUNTS_PROD="+prod)
				out, err := cmd.CombinedOutput()
				t.Log(string(out))
				must(t, err)
				beat("tablet")
				checkCounts(t, a, admin, 200, 2, 3)
				a.request(t, "/api/access/logout", "", "1", 204, &http.Cookie{Name: sessionCookie, Value: admin})
				checkCounts(t, a, admin, 401, 0, 0)
			})
			return nil
		})
	}))
}

func TestCountsRestart(t *testing.T) {
	stage := os.Getenv("RODNIK_COUNTS_STAGE")
	if stage == "" {
		return
	}
	a, b := countsSite(t, stage), countsSite(t, os.Getenv("RODNIK_COUNTS_PROD"))
	admin := countsAdmin(t, a)
	id, err := New(a.service.db).FindAccount(t.Context(), userID+1)
	must(t, err)
	var at time.Time
	must(t, a.service.db.QueryRow("SELECT last_heartbeat_at FROM accounts WHERE id=$1", id).Scan(&at))
	if !at.Equal(initial.Add(time.Second)) {
		t.Fatal(at)
	}
	t.Log("latest across devices", at)
	a.now = initial.Add(359 * time.Second)
	checkCounts(t, a, admin, 200, 2, 3)
	a.now = initial.Add(360 * time.Second)
	checkCounts(t, a, admin, 200, 1, 3)
	checkCounts(t, b, countsAdmin(t, b), 200, 0, 1)
}

func TestCountsBrowser(t *testing.T) {
	if os.Getenv("RODNIK_BROWSER_TEST") != "counts" {
		return
	}
	goose.SetLogger(goose.NopLogger())
	f := countsSite(t, os.Getenv("RODNIK_TEST_SOCKET"))
	seconds, err := strconv.Atoi(os.Getenv("COUNTS_TIME"))
	must(t, err)
	if size := os.Getenv("LIST_SIZE"); size != "" {
		n, err := strconv.Atoi(size)
		must(t, err)
		seedList(t, f, n)
	} else if seconds == 0 {
		seedCounts(t, f.service.db, 3)
	}
	f.now = initial.Add(time.Duration(seconds) * time.Second)
	f.service.adminLogin, f.service.adminPassword = os.Getenv("ADMIN_LOGIN"), os.Getenv("ADMIN_PASSWORD")
	f.mux.Handle("GET /", http.FileServer(http.Dir("../../frontend/dist-stage")))
	f.mux.HandleFunc("GET /admin", func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, "../../frontend/dist-stage/index.html")
	})
	server := httptest.NewTLSServer(f.mux)
	defer server.Close()
	fmt.Println(server.URL)
	_, err = io.Copy(io.Discard, os.Stdin)
	must(t, err)
}
