package access

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
)

func (f *fixture) palette(t *testing.T, c *http.Cookie, method, query, body, header string, status int, want string) {
	t.Helper()
	r := httptest.NewRequest(method, "/api/access/palette"+query, strings.NewReader(body))
	if c != nil {
		r.AddCookie(c)
	}
	if header != "" {
		r.Header.Set("X-Rodnik", header)
	}
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	f.mux.ServeHTTP(w, r)
	if w.Code != status {
		t.Errorf("%s = %d, want %d", method, w.Code, status)
		return
	}
	if w.Header().Get("Cache-Control") != "no-store" || len(w.Result().Cookies()) != 0 {
		t.Fatal("unsafe palette response")
	}
	if status != 200 {
		if w.Body.Len() != 0 {
			t.Fatal("rejection exposed data")
		}
		return
	}
	if strings.TrimSpace(w.Body.String()) != fmt.Sprintf(`{"palette":%q}`, want) {
		t.Fatalf("expected only palette %q", want)
	}
}

func paletteSession(t *testing.T, db *sql.DB, telegramID int64, key string) *http.Cookie {
	t.Helper()
	q := New(db)
	id, err := q.RegisterAccount(t.Context(), telegramID)
	must(t, err)
	hash := digest(key)
	must(t, q.RememberDevice(t.Context(), RememberDeviceParams{AccountID: id, DeviceHash: hash, FirstLogin: initial}))
	must(t, q.IssueSession(t.Context(), IssueSessionParams{SessionHash: hash, AccountID: id, DeviceHash: hash, SignedInAt: initial, ExpiresAt: initial.Add(time.Hour)}))
	return &http.Cookie{Name: sessionCookie, Value: key}
}

func TestAccountPalette(t *testing.T) {
	must(t, testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		must(t, err)
		defer db.Close()
		must(t, goose.Up(db, "../migrations"))
		f := setup(t, db, client)
		c := paletteSession(t, db, userID, "first")
		f.palette(t, c, "GET", "", "", "", 200, "honey")
		f.palette(t, c, "PATCH", "", `{"palette":"spring"}`, "1", 200, "spring")
		f.palette(t, c, "GET", "", "", "", 200, "spring")
		f.palette(t, c, "PATCH", "", `{"palette":"other"}`, "1", 400, "")
		f.palette(t, c, "PATCH", "", `{"palette":"leaf","accountId":2}`, "1", 400, "")
		f.palette(t, c, "PATCH", "", `{"palette":"leaf"}`, "", 403, "")
		f.palette(t, nil, "GET", "", "", "", 401, "")
		f.palette(t, nil, "PATCH", "", `{"palette":"leaf"}`, "1", 401, "")
		return nil
	}))
}

// Compare whole rows in memory, without printing device or session data.
func paletteSnapshot(t *testing.T, db *sql.DB) string {
	t.Helper()
	var rows string
	must(t, db.QueryRow(`SELECT jsonb_build_array(
 (SELECT jsonb_agg(to_jsonb(a)-'palette' ORDER BY id) FROM accounts a),
 (SELECT jsonb_agg(d ORDER BY account_id,device_hash) FROM account_devices d),
 (SELECT jsonb_agg(s ORDER BY session_hash) FROM account_sessions s),
 (SELECT jsonb_agg(m ORDER BY account_id) FROM tree_memberships m),
 (SELECT jsonb_agg(b ORDER BY account_id) FROM tree_bindings b),
 (SELECT jsonb_agg(c ORDER BY id) FROM cards c),
 (SELECT jsonb_agg(l) FROM parent_links l),
 (SELECT jsonb_agg(p ORDER BY id) FROM people p),
 (SELECT jsonb_agg(f) FROM family_trees f)
 )::text`).Scan(&rows))
	return rows
}

func TestAccountPaletteUpgrade(t *testing.T) {
	must(t, testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		must(t, err)
		defer db.Close()
		must(t, goose.UpTo(db, "../migrations", 14))
		a := paletteSession(t, db, userID, "first")
		b := paletteSession(t, db, userID+1, "second")
		_, err = db.Exec(`
 INSERT INTO family_trees VALUES ('family');
 INSERT INTO people VALUES ('parent'),('child');
 INSERT INTO cards(tree_id,person_id,name) VALUES ('family','parent','Оля'),('family','child','Юра');
 INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES ('family','parent','child');
 INSERT INTO tree_memberships VALUES (1,'family'),(2,'family');
 INSERT INTO tree_bindings VALUES (1,'family','parent'),(2,'family','child');`)
		must(t, err)
		before := paletteSnapshot(t, db)
		must(t, goose.Up(db, "../migrations"))
		f := setup(t, db, client)
		check := func(first, second string) {
			t.Helper()
			var x, y string
			must(t, db.QueryRow("SELECT a.palette,b.palette FROM accounts a,accounts b WHERE a.id=1 AND b.id=2").Scan(&x, &y))
			if x != first || y != second || paletteSnapshot(t, db) != before {
				t.Fatal("unexpected account, session or family change")
			}
			f.palette(t, a, "GET", "", "", "", 200, x)
			f.palette(t, b, "GET", "", "", "", 200, y)
		}
		check("honey", "honey")
		f.palette(t, b, "PATCH", "", `{"palette":"leaf"}`, "1", 200, "leaf")
		for _, value := range []string{"spring", "leaf", "honey", "spring"} {
			for range 2 {
				f.palette(t, a, "PATCH", "", fmt.Sprintf(`{"palette":%q}`, value), "1", 200, value)
				check(value, "leaf")
			}
		}
		admin := &http.Cookie{Name: sessionCookie, Value: "admin"}
		must(t, New(db).IssueAdminSession(t.Context(), IssueAdminSessionParams{SessionHash: digest(admin.Value), DeviceHash: digest("test"), SignedInAt: initial, ExpiresAt: initial.Add(time.Hour)}))
		for _, body := range []string{`{"palette":"rain"}`, `{"palette":"honey","accountId":2}`, `{"palette":"leaf","palette":"honey"}`, `{}`, `{"palette":null}`, `{"palette":"honey"}{}`} {
			f.palette(t, a, "PATCH", "", body, "1", 400, "")
			check("spring", "leaf")
		}
		const body = `{"palette":"honey"}`
		f.palette(t, a, "GET", "?accountId=2", "", "", 400, "")
		f.palette(t, a, "PATCH", "?accountId=2", body, "1", 400, "")
		for _, header := range []string{"", "0"} {
			f.palette(t, a, "PATCH", "", body, header, 403, "")
		}
		denied := func(c *http.Cookie, query string) {
			f.palette(t, c, "GET", query, "", "", 401, "")
			f.palette(t, c, "PATCH", query, body, "1", 401, "")
		}
		denied(admin, "")
		denied(nil, "")
		denied(nil, "?interview=example")
		f.now = initial.Add(time.Hour)
		denied(a, "")
		f.now = initial
		check("spring", "leaf")
		f.request(t, "/api/access/logout", "", "1", 204, a)
		before = paletteSnapshot(t, db)
		denied(a, "")
		if paletteSnapshot(t, db) != before {
			t.Fatal("revoked request changed data")
		}
		w := f.request(t, base, "", "1", 200)
		var attempt struct{ Nonce string }
		must(t, json.Unmarshal(w.Body.Bytes(), &attempt))
		token := f.sign(t, attempt.Nonce, client, initial.Add(time.Minute))
		login := f.request(t, base+"/confirm", fmt.Sprintf(`{"idToken":%q}`, token), "1", 204, issued(t, w, attemptCookie))
		a = issued(t, login, sessionCookie)
		before = paletteSnapshot(t, db)
		must(t, goose.Up(db, "../migrations"))
		check("spring", "leaf")
		binary, err := os.Executable()
		must(t, err)
		cmd := exec.Command(binary, "-test.run=^TestPaletteRestart$")
		cmd.Stdin = strings.NewReader(a.Value)
		cmd.Env = append(os.Environ(), "RODNIK_PALETTE_SOCKET="+dir)
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatal(err, string(out))
		}
		check("spring", "leaf")
		return nil
	}))
}

func TestPaletteRestart(t *testing.T) {
	dir := os.Getenv("RODNIK_PALETTE_SOCKET")
	if dir == "" {
		return
	}
	db, err := testpostgres.Open(dir)
	must(t, err)
	defer db.Close()
	key, err := io.ReadAll(os.Stdin)
	must(t, err)
	f := setup(t, db, client)
	f.palette(t, &http.Cookie{Name: sessionCookie, Value: string(key)}, "GET", "", "", "", 200, "spring")
	f.palette(t, &http.Cookie{Name: sessionCookie, Value: "second"}, "GET", "", "", "", 200, "leaf")
}
