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

	"github.com/go-jose/go-jose/v4"
	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

// Run only in a disposable source copy, next to telegram_sign_in_test.go.
func TestVerifierSessions(t *testing.T) {
	var cluster string
	must(t, testpostgres.WithCluster(func(dir string) error {
		cluster = dir
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.Up(db, "../migrations"); err != nil {
			return err
		}
		f := setup(t, db, client)
		f.now = time.Date(2028, 1, 31, 12, 0, 0, 0, time.UTC)
		count := func(a, s int) {
			t.Helper()
			var accounts, sessions int
			must(t, db.QueryRow("select (select count(*) from accounts), (select count(*) from account_sessions)").Scan(&accounts, &sessions))
			if a != accounts || s != sessions {
				t.Fatalf("found %d accounts and %d sessions", accounts, sessions)
			}
		}
		begin := func(id int64, iss string) (*http.Cookie, string, string) {
			w := f.request(t, base, "", "1", 200)
			var attempt struct{ Nonce string }
			must(t, json.Unmarshal(w.Body.Bytes(), &attempt))
			signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: f.key}, nil)
			must(t, err)
			b, err := json.Marshal(map[string]any{"id": id, "sub": fmt.Sprint(id), "iss": iss, "aud": client, "iat": f.now.Unix(), "exp": f.now.Add(time.Minute).Unix(), "nonce": attempt.Nonce, "name": "Тест", "preferred_username": "example"})
			must(t, err)
			signed, err := signer.Sign(b)
			must(t, err)
			token, err := signed.CompactSerialize()
			must(t, err)
			return issued(t, w, attemptCookie), fmt.Sprintf("{\"idToken\":%q}", token), fmt.Sprintf("{\"nonce\":%q}", attempt.Nonce)
		}
		const confirm = base + "/confirm"
		const reg = base + "/register"
		const read = "/api/access/session"
		const out = "/api/access/logout"
		c, proof, body := begin(111, "https://wrong.invalid")
		f.request(t, confirm, proof, "1", 401, c)
		f.request(t, reg, body, "1", 401, c)
		c, proof, body = begin(111, issuer)
		f.request(t, confirm, proof, "1", 202, c)
		f.now = f.now.Add(time.Minute)
		f.request(t, reg, body, "1", 401, c)
		count(0, 0)
		t.Log("Wrong issuer and proof expired after warning: 401, accounts=0 sessions=0")
		c, proof, body = begin(111, issuer)
		f.request(t, confirm, proof, "", 403, c)
		f.request(t, reg, body, "1", 401, c)
		f.request(t, confirm, proof, "1", 202, c)
		f.request(t, reg, body, "", 403, c)
		count(0, 0)
		calls := make(chan *httptest.ResponseRecorder, 2)
		for range 2 {
			go func() {
				r := httptest.NewRequest("POST", reg, strings.NewReader(body))
				r.AddCookie(c)
				r.Header.Set("Content-Type", "application/json")
				r.Header.Set("X-Rodnik", "1")
				w := httptest.NewRecorder()
				f.mux.ServeHTTP(w, r)
				calls <- w
			}()
		}
		a, b := <-calls, <-calls
		if a.Code != 204 {
			a, b = b, a
		}
		if a.Code != 204 || b.Code != 401 || len(b.Result().Cookies()) > 0 {
			t.Fatalf("same attempt statuses %d %d", a.Code, b.Code)
		}
		keyA := issued(t, a, sessionCookie)
		markerA := issued(t, a, deviceCookie)
		count(1, 1)
		t.Log("Two registration POSTs for one confirmed attempt: 204 + 401, accounts=1 sessions=1")
		c, proof, body = begin(222, issuer)
		f.request(t, confirm, proof, "1", 202, c)
		b = f.request(t, reg, body, "1", 204, c)
		keyB := issued(t, b, sessionCookie)
		idA, err := New(db).FindAccount(t.Context(), 111)
		must(t, err)
		idB, err := New(db).FindAccount(t.Context(), 222)
		must(t, err)
		if idA == idB {
			t.Fatal("matched identities by name")
		}
		check := func(key *http.Cookie, id int64) {
			t.Helper()
			got, err := f.service.CurrentAccount(t.Context(), key.Value)
			must(t, err)
			if got != id {
				t.Fatal("changed account")
			}
		}
		check(keyA, idA)
		check(keyB, idB)
		f.request(t, out, "", "1", 204, keyA)
		f.request(t, read, "", "", 401, keyA)
		f.request(t, read, "", "", 401, markerA)
		f.request(t, read, "", "", 204, keyB)
		count(2, 2)
		must(t, goose.Up(db, "../migrations"))
		c, proof, _ = begin(111, issuer)
		a = f.request(t, confirm, proof, "1", 204, c, markerA)
		newKey := issued(t, a, sessionCookie)
		if newKey.Value == keyA.Value || issued(t, a, deviceCookie).Value != markerA.Value {
			t.Fatal("wrong session or device")
		}
		check(newKey, idA)
		check(keyB, idB)
		f.request(t, confirm, proof, "1", 401, c, markerA)
		f.request(t, read, "", "", 401, keyA)
		count(2, 3)
		t.Logf("Same profile names, different signed IDs: accounts %d and %d. Logout revokes only A. Return A on fresh key, replay rejected. accounts=2 sessions=3", idA, idB)
		f.now = time.Date(2028, 4, 30, 12, 1, 0, 0, time.UTC)
		f.now = f.now.Add(-time.Microsecond)
		f.request(t, read, "", "", 204, newKey)
		f.now = f.now.Add(time.Microsecond)
		f.request(t, read, "", "", 401, newKey)
		t.Log("Jan 31 to Apr 30: GET 204 just before cutoff, 401 exactly at cutoff")
		return nil
	}))
	if _, err := os.Stat(cluster); !os.IsNotExist(err) {
		t.Fatal("cleanup not confirmed")
	}
	t.Log("Cluster removed")
}
