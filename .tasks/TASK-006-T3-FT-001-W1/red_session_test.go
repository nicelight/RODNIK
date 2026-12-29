package access

import (
	"encoding/json"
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

func TestRedSession(t *testing.T) {
	var temp string
	must(t, testpostgres.WithCluster(func(dir string) error {
		temp = dir
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.Up(db, "../migrations"); err != nil {
			return err
		}
		f := setup(t, db, client)
		start := func(previous ...*http.Cookie) (*http.Cookie, string, string) {
			w := f.request(t, base, "", "1", 200, previous...)
			var b struct{ Nonce string }
			must(t, json.Unmarshal(w.Body.Bytes(), &b))
			return issued(t, w, attemptCookie), fmt.Sprintf(`{"idToken":%q}`, f.sign(t, b.Nonce, client, f.now.Add(time.Hour))), fmt.Sprintf(`{"nonce":%q}`, b.Nonce)
		}
		check := func(a, s, r, d int) {
			t.Helper()
			var accounts, sessions, revoked, devices int
			must(t, db.QueryRow("SELECT (SELECT count(*) FROM accounts), count(*), count(revoked_at), (SELECT count(*) FROM account_devices) FROM account_sessions").Scan(&accounts, &sessions, &revoked, &devices))
			if accounts != a || sessions != s || revoked != r || devices != d {
				t.Fatalf("state=%d/%d/%d/%d", accounts, sessions, revoked, devices)
			}
		}
		const confirm = base + "/confirm"
		const reg = base + "/register"
		const read = "/api/access/session"
		const logout = "/api/access/logout"
		old, proof, body := start()
		f.request(t, confirm, proof, "1", 202, old)
		a, p, b := start(old)
		f.request(t, reg, body, "1", 401, old)
		f.request(t, reg, body, "1", 401, a)
		f.request(t, confirm, proof, "1", 401, a)
		f.request(t, confirm, p, "1", 202, a)
		setup(t, db, "101002").request(t, reg, b, "1", 401, a)
		check(0, 0, 0, 0)
		t.Log("Replaced pending attempt and cross-application registration rejected. No accounts, devices or sessions.")
		first := f.request(t, reg, b, "1", 204, a)
		key1, mark1 := issued(t, first, sessionCookie), issued(t, first, deviceCookie)
		f.now = f.now.Add(24 * time.Hour)
		second, token, _ := start()
		ch := make(chan *httptest.ResponseRecorder, 2)
		for range 2 {
			go func() {
				req := httptest.NewRequest("POST", confirm, strings.NewReader(token))
				req.AddCookie(second)
				req.Header.Set("Content-Type", "application/json")
				req.Header.Set("X-Rodnik", "1")
				w := httptest.NewRecorder()
				f.mux.ServeHTTP(w, req)
				ch <- w
			}()
		}
		x, y := <-ch, <-ch
		if x.Code != 204 {
			x, y = y, x
		}
		if x.Code != 204 || y.Code != 401 || len(y.Result().Cookies()) != 0 {
			t.Fatalf("concurrent status=%d/%d", x.Code, y.Code)
		}
		key2, mark2 := issued(t, x, sessionCookie), issued(t, x, deviceCookie)
		if key1.Value == key2.Value || mark1.Value == mark2.Value {
			t.Fatal("crossed profiles")
		}
		id1, err := f.service.CurrentAccount(t.Context(), key1.Value)
		must(t, err)
		id2, err := f.service.CurrentAccount(t.Context(), key2.Value)
		must(t, err)
		if id1 != id2 {
			t.Fatal("account split")
		}
		check(1, 2, 0, 2)
		t.Log("Concurrent confirmation by an existing account in second profile returned 204 + 401. Total one account, two sessions and two devices.")
		f.request(t, logout, "", "1", 204, key1, mark1)
		f = setup(t, db, client)
		f.now = f.now.Add(48 * time.Hour)
		f.request(t, read, "", "", 401, key1)
		f.request(t, read, "", "", 401, mark1)
		f.request(t, read, "", "", 204, key2)
		check(1, 2, 1, 2)
		c, p, _ := start()
		renewed := f.request(t, confirm, p, "1", 204, c, mark1)
		key3 := issued(t, renewed, sessionCookie)
		if issued(t, renewed, deviceCookie).Value != mark1.Value || key3.Value == key1.Value {
			t.Fatal("profile or key error")
		}
		f.request(t, read, "", "", 401, key1)
		f.request(t, read, "", "", 204, key2)
		f.request(t, read, "", "", 204, key3)
		check(1, 3, 1, 2)
		f.now = time.Date(2028, 2, 29, 12, 30, 0, 0, time.UTC)
		f.request(t, read, "", "", 204, key2)
		f.now = time.Date(2028, 3, 1, 12, 30, 0, 0, time.UTC)
		f.request(t, read, "", "", 401, key2)
		f.request(t, read, "", "", 204, key3)
		t.Log("Logout isolated, old key rejected on restart and renewal. Refreshed profile retained device. December 1 login expired March 1 independently of December 2 login.")
		return nil
	}))
	if _, err := os.Stat(temp); !os.IsNotExist(err) {
		t.Fatal("cluster cleanup")
	}
	t.Log("Cluster removed.")
}
