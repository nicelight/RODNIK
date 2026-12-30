package access

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/go-jose/go-jose/v4"
	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

const client = "101001"
const userID = 12345678901
const base = "/api/access/telegram"

var initial = time.Date(2027, 11, 30, 12, 30, 0, 0, time.UTC)

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

type fixture struct {
	now     time.Time
	key     *rsa.PrivateKey
	service *Service
	mux     *http.ServeMux
}

func setup(t *testing.T, db *sql.DB, app string) *fixture {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	must(t, err)
	f := &fixture{now: initial, key: key, mux: http.NewServeMux()}
	f.service = newService(db, app, &oidc.StaticKeySet{PublicKeys: []crypto.PublicKey{&key.PublicKey}}, func() time.Time { return f.now })
	Register(f.mux, f.service)
	return f
}
func (f *fixture) sign(t *testing.T, nonce, aud string, expires time.Time, username ...string) string {
	signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: f.key}, nil)
	must(t, err)
	claims := map[string]any{"id": userID, "nonce": nonce, "iss": issuer, "aud": aud, "sub": "test-subject", "iat": f.now.Unix(), "exp": expires.Unix()}
	if len(username) > 0 {
		claims["preferred_username"] = username[0]
	}
	body, err := json.Marshal(claims)
	must(t, err)
	signed, err := signer.Sign(body)
	must(t, err)
	raw, err := signed.CompactSerialize()
	must(t, err)
	return raw
}

func (f *fixture) request(t *testing.T, path, body, header string, status int, cookies ...*http.Cookie) *httptest.ResponseRecorder {
	t.Helper()
	method := "POST"
	if path == "/api/access/session" {
		method = "GET"
	}
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	if header != "" {
		r.Header.Set("X-Rodnik", header)
	}
	r.Header.Set("Content-Type", "application/json")
	for _, c := range cookies {
		r.AddCookie(c)
	}
	w := httptest.NewRecorder()
	f.mux.ServeHTTP(w, r)
	if w.Code != status {
		t.Fatalf("%s = %d, want %d", path, w.Code, status)
	}
	if status >= 400 && (len(w.Result().Cookies()) != 0 || w.Body.Len() != 0) {
		t.Fatal("rejection exposed data")
	}
	return w
}

func issued(t *testing.T, w *httptest.ResponseRecorder, name string) *http.Cookie {
	t.Helper()
	for _, c := range w.Result().Cookies() {
		if c.Name == name {
			if !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.Path != "/" || c.Domain != "" || c.MaxAge == 0 {
				t.Fatal("unsafe cookie", name)
			}
			return c
		}
	}
	t.Fatalf("missing %s", name)
	return nil
}

// These format/guard checks need no PostgreSQL. The integration case below
// separately proves that valid attempts preserve accounts and sessions.
func TestRegistrationAgeHTTP(t *testing.T) {
	f := &fixture{service: &Service{}, mux: http.NewServeMux()}
	Register(f.mux, f.service)
	for _, body := range []string{
		`{"nonce":"n"}`,
		`{"nonce":"n","ageConfirmed":false}`,
		`{"nonce":"n","ageConfirmed":"true"}`,
		`{"nonce":"n","ageConfirmed":1}`,
		`{"nonce":"n","ageConfirmed":null}`,
		`{"nonce":"n","ageConfirmed":false,"ageConfirmed":true}`,
		`{"nonce":"n","nonce":"n","ageConfirmed":true}`,
		`{"nonce":"n","ageConfirmed":true,"extra":1}`,
		`{"nonce":"","ageConfirmed":true}`,
		`{"nonce":"n","ageConfirmed":true}{}`,
	} {
		f.request(t, base+"/register", body, "1", 400)
	}
	// Correct JSON reaches the service, which has no configured verifier here.
	f.request(t, base+"/register", `{"nonce":"n","ageConfirmed":true}`, "1", 503)
	f.request(t, base+"/register", `{"ageConfirmed":true,"nonce":"n"}`, "1", 503)
	if session, err := f.service.register(t.Context(), "attempt", "nonce", "", false); session != nil || err != ageUnconfirmed {
		t.Fatal("service must reject age before using verifier or database")
	}
}

func TestTelegramSite(t *testing.T) {
	must(t, testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		// Previous product schema is just the version ledger.
		if _, err := goose.EnsureDBVersion(db); err != nil {
			return err
		}
		if err := goose.Up(db, "../migrations"); err != nil {
			return err
		}
		t.Run("signed identity, explicit registration and revocation", func(t *testing.T) {
			verifyAccess(t, db)
		})
		return nil
	}))
}

func verifyAccess(t *testing.T, db *sql.DB) {
	ctx := t.Context()
	f := setup(t, db, client)
	setup(t, db, "").request(t, base, "", "1", 503)
	for _, path := range []string{base, base + "/confirm", base + "/register", base + "/cancel", "/api/access/logout"} {
		for _, header := range []string{"", "0"} {
			f.request(t, path, "", header, 403)
		}
	}
	checkCounts := func(accounts, sessions int) {
		t.Helper()
		var a, s int
		must(t, db.QueryRow("SELECT (SELECT count(*) FROM accounts), (SELECT count(*) FROM account_sessions)").Scan(&a, &s))
		if a != accounts || s != sessions {
			t.Fatalf("accounts=%d sessions=%d", a, s)
		}
	}
	begin := func() (*http.Cookie, string) {
		w := f.request(t, base, "", "1", 200)
		var body struct {
			Nonce    string
			ClientID int64
		}
		must(t, json.Unmarshal(w.Body.Bytes(), &body))
		if body.Nonce == "" || body.ClientID != 101001 {
			t.Fatal("missing attempt")
		}
		return issued(t, w, attemptCookie), body.Nonce
	}
	confirm := func(c *http.Cookie, token string, status int) *httptest.ResponseRecorder {
		return f.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q}`, token), "1", status, c)
	}
	register := func(c *http.Cookie, n string, status int) *httptest.ResponseRecorder {
		return f.request(t, base+"/register", fmt.Sprintf(`{"nonce":%q,"ageConfirmed":true}`, n), "1", status, c)
	}
	makeProof := func(n string) string { return f.sign(t, n, client, f.now.Add(time.Hour)) }
	c, n := begin()
	valid := makeProof(n)
	f.request(t, base+"/confirm", `{"id":12345678901}`, "1", 400, c)
	register(c, n, 401)
	other := setup(t, db, "101002")
	confirm(c, other.sign(t, n, client, f.now.Add(time.Hour)), 401)
	confirm(c, f.sign(t, n, "101002", f.now.Add(time.Hour)), 401)
	confirm(c, f.sign(t, n, client, f.now), 401)
	confirm(c, makeProof("wrong"), 401)
	confirm(c, "12345678901", 401)
	parts := strings.Split(valid, ".")
	parts[1] = strings.Split(makeProof("tampered"), ".")[1]
	confirm(c, strings.Join(parts, "."), 401)
	c2, n2 := begin()
	confirm(c2, valid, 401)
	confirm(c, valid, 202)
	other.request(t, base+"/register", fmt.Sprintf(`{"nonce":%q,"ageConfirmed":true}`, n), "1", 401, c)
	confirm(c, valid, 401)
	register(c, n2, 401)
	f.request(t, base+"/cancel", "", "1", 204, c)
	register(c, n, 401)
	f.now = f.now.Add(attemptTTL)
	confirm(c2, makeProof(n2), 401)
	checkCounts(0, 0)
	t.Log("invalid proofs, replay, cancellation and expiry: no accounts or sessions")

	c, n = begin()
	c2, n2 = begin()
	valid = makeProof(n)
	confirm(c, valid, 202)
	confirm(c2, makeProof(n2), 202)
	checkCounts(0, 0)
	// FT-002-AC-003: a valid proof alone must never create an account.
	for _, body := range []string{
		fmt.Sprintf(`{"nonce":%q}`, n),
		fmt.Sprintf(`{"nonce":%q,"ageConfirmed":false}`, n),
		fmt.Sprintf(`{"nonce":%q,"ageConfirmed":"true"}`, n),
		fmt.Sprintf(`{"nonce":%q,"ageConfirmed":null}`, n),
		fmt.Sprintf(`{"nonce":%q,"ageConfirmed":false,"ageConfirmed":true}`, n),
		fmt.Sprintf(`{"nonce":%q,"ageConfirmed":true,"extra":1}`, n),
	} {
		f.request(t, base+"/register", body, "1", 400, c)
		checkCounts(0, 0)
	}
	t.Log("FT-002-AC-003: invalid age confirmation creates no accounts or sessions")

	// Fail the final insert to exercise atomicity of identity, device and session.
	_, err := db.Exec("ALTER TABLE account_sessions ADD CONSTRAINT deny_insert CHECK (false)")
	must(t, err)
	register(c, n, 503)
	checkCounts(0, 0)
	_, err = db.Exec("ALTER TABLE account_sessions DROP CONSTRAINT deny_insert")
	must(t, err)
	results := make(chan *session, 2)
	failures := make(chan error, 2)
	for _, item := range []struct {
		c *http.Cookie
		n string
	}{{c, n}, {c2, n2}} {
		go func() {
			result, err := f.service.register(ctx, item.c.Value, item.n, "", true)
			if err != nil {
				failures <- err
			} else {
				results <- result
			}
		}()
	}
	var sessions []*session
	for range 2 {
		select {
		case result := <-results:
			sessions = append(sessions, result)
		case err := <-failures:
			t.Fatal(err)
		}
	}
	checkCounts(1, 2)
	register(c, n, 401)
	confirm(c, valid, 401)
	account, err := New(db).FindAccount(ctx, userID)
	must(t, err)
	for _, session := range sessions {
		id, err := f.service.CurrentAccount(ctx, session.key)
		must(t, err)
		if id != account {
			t.Fatal("account mismatch")
		}
	}
	first := sessions[0]
	old := &http.Cookie{Name: sessionCookie, Value: first.key}
	device := &http.Cookie{Name: deviceCookie, Value: first.device}
	f.request(t, "/api/access/session", "", "", 401, device)
	f.request(t, "/api/access/logout", "", "", 403, old)
	f.request(t, "/api/access/session", "", "", 204, old)
	logout := f.request(t, "/api/access/logout", "", "1", 204, old, device)
	if issued(t, logout, sessionCookie).MaxAge >= 0 || len(logout.Result().Cookies()) != 1 {
		t.Fatal("logout must clear session only")
	}
	f.request(t, "/api/access/session", "", "", 401, old)
	must(t, goose.Up(db, "../migrations"))
	previous := f.now
	f = setup(t, db, client)
	f.now = previous.Add(time.Hour)
	c, n = begin()
	w := f.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q}`, makeProof(n)), "1", 204, c, device)
	renewed := issued(t, w, sessionCookie)
	if issued(t, w, deviceCookie).Value != device.Value || renewed.Value == old.Value {
		t.Fatal("incorrect key or device rotation")
	}
	id, err := f.service.CurrentAccount(ctx, renewed.Value)
	must(t, err)
	if id != account {
		t.Fatal("changed account on repeat")
	}
	var firstLogin time.Time
	must(t, db.QueryRow("SELECT first_login FROM account_devices WHERE account_id=$1 AND device_hash=$2", id, digest(device.Value)).Scan(&firstLogin))
	if !firstLogin.Equal(previous) {
		t.Fatal("first login lost")
	}
	checkCounts(1, 3)
	t.Logf("account %d unchanged across concurrent registration, migration, logout and repeat login", account)
	f.request(t, "/api/access/session", "", "", 401, old)
	boundary := time.Date(2028, 2, 29, 13, 40, 0, 0, time.UTC)
	f.now = boundary.Add(-time.Microsecond)
	f.request(t, "/api/access/session", "", "", 204, renewed)
	f.now = boundary
	f.request(t, "/api/access/session", "", "", 401, renewed)
	t.Log("November 30 -> February 29: expired exactly at three months")
}

// Compiled into the test binary only. Playwright keeps the isolated database
// process alive while replacing the server process.
func TestBrowserCluster(t *testing.T) {
	if os.Getenv("RODNIK_BROWSER_TEST") != "cluster" {
		return
	}
	must(t, testpostgres.WithCluster(func(dir string) error {
		fmt.Println(dir)
		_, err := io.Copy(io.Discard, os.Stdin)
		return err
	}))
}

func RunBrowserSite(t *testing.T, register func(*http.ServeMux, *sql.DB, *Service)) {
	if os.Getenv("RODNIK_BROWSER_TEST") != "site" {
		return
	}
	db, err := testpostgres.Open(os.Getenv("RODNIK_TEST_SOCKET"))
	must(t, err)
	defer db.Close()
	goose.SetLogger(goose.NopLogger())
	must(t, goose.Up(db, "../migrations"))
	f := setup(t, db, client)
	register(f.mux, db, f.service)
	f.mux.Handle("GET /", http.FileServer(http.Dir("../../frontend/dist-stage")))
	f.mux.HandleFunc("POST /fake-login", func(w http.ResponseWriter, r *http.Request) {
		b, err := io.ReadAll(r.Body)
		if err != nil {
			w.WriteHeader(400)
			return
		}
		fmt.Fprint(w, f.sign(t, string(b), client, f.now.Add(time.Hour)))
	})
	f.mux.HandleFunc("GET /fake-registration-counts", func(w http.ResponseWriter, r *http.Request) {
		var accounts, bindings, sessions int
		if err := db.QueryRow("SELECT (SELECT count(*) FROM accounts), (SELECT count(*) FROM accounts WHERE telegram_id IS NOT NULL), (SELECT count(*) FROM account_sessions)").Scan(&accounts, &bindings, &sessions); err != nil {
			w.WriteHeader(500)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]int{"accounts": accounts, "bindings": bindings, "sessions": sessions})
	})
	server := httptest.NewTLSServer(f.mux)
	defer server.Close()
	fmt.Println(server.URL)
	expected, err := io.ReadAll(os.Stdin)
	must(t, err)
	if len(expected) > 0 {
		var saved struct{ TreeID, CardID, PersonID, Name, ParentID, ParentCardID, ParentName string }
		must(t, json.Unmarshal(expected, &saved))
		fresh, err := testpostgres.Open(os.Getenv("RODNIK_TEST_SOCKET"))
		must(t, err)
		defer fresh.Close()
		wantCards := 1
		if saved.ParentID != "" {
			wantCards++
			var id, card, name string
			must(t, fresh.QueryRow(`SELECT parent_id,id,name FROM parent_links l JOIN cards c
              ON c.tree_id=l.tree_id AND c.person_id=l.parent_id
              WHERE l.tree_id=$1 AND child_id=$2 AND (SELECT count(*) FROM parent_links)=1`, saved.TreeID, saved.PersonID).Scan(&id, &card, &name))
			if id != saved.ParentID || card != saved.ParentCardID || name != saved.ParentName {
				t.Fatal("parent differs from database")
			}
			fmt.Fprintf(os.Stderr, "database parent=%s card=%s name=%s child=%s\n", id, card, name, saved.PersonID)
		}
		var treeID, cardID, personID, name string
		must(t, fresh.QueryRow(`SELECT tree_id,id,person_id,name FROM cards JOIN tree_bindings USING(tree_id,person_id)
 JOIN tree_memberships USING(tree_id,account_id) WHERE account_id=1 AND (SELECT count(*) FROM cards)=$1 AND (SELECT count(*) FROM family_trees)=1`, wantCards).Scan(&treeID, &cardID, &personID, &name))
		if saved.TreeID != treeID || saved.CardID != cardID || saved.PersonID != personID || saved.Name != name {
			t.Fatal("browser IDs differ from database")
		}
		fmt.Fprintf(os.Stderr, "database tree=%s card=%s person=%s name=%s\n", treeID, cardID, personID, name)
	}
	var count int
	must(t, db.QueryRow("SELECT count(*) FROM accounts").Scan(&count))
	wantAccounts := 1
	if value := os.Getenv("RODNIK_TEST_EXPECT_ACCOUNTS"); value != "" {
		parsed, err := strconv.Atoi(value)
		must(t, err)
		if parsed < 1 {
			t.Fatal("invalid expected browser account count")
		}
		wantAccounts = parsed
	}
	if count != wantAccounts {
		t.Fatalf("expected %d accounts after browser sign-in, got %d", wantAccounts, count)
	}
	id, err := New(db).FindAccount(t.Context(), userID)
	must(t, err)
	if id != 1 {
		t.Fatal("expected stable first account ID")
	}
}
