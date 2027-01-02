package tree

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/access"
	"rodnik/internal/testpostgres"
)

type photoFixtureStore struct {
	objects map[string][]byte
	removed map[string]bool
}

func (s *photoFixtureStore) SignUpload(_ context.Context, key string, _ int64, _ []byte, _ time.Duration) (string, map[string]string, error) {
	return key, map[string]string{"If-None-Match": "*"}, nil
}
func (s *photoFixtureStore) VerifyAndThumbnail(_ context.Context, key, thumb string, size int64, hash []byte, contentType string) error {
	data, ok := s.objects[key]
	if !ok {
		return errPhotoMissing
	}
	sum := sha256.Sum256(data)
	if int64(len(data)) != size || hex.EncodeToString(sum[:]) != hex.EncodeToString(hash) {
		return errPhotoInvalid
	}
	preview, err := profileThumbnail(data, contentType)
	if err != nil {
		return err
	}
	s.objects[thumb] = preview
	return nil
}
func (s *photoFixtureStore) SignThumbnail(_ context.Context, key string, _ time.Duration) (string, error) {
	return "preview:" + key, nil
}
func (s *photoFixtureStore) SignOriginal(_ context.Context, key, _ string) (string, error) {
	return "original:" + key, nil
}
func (s *photoFixtureStore) Remove(_ context.Context, key string) error {
	delete(s.objects, key)
	s.removed[key] = true
	return nil
}

func photoReq(t *testing.T, h http.Handler, sessionKey, method, path, body string, want int, approval ...bool) string {
	t.Helper()
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("X-Rodnik", "1")
	if sessionKey != "" {
		r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: sessionKey})
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != want {
		t.Fatalf("%s %s: status %d want %d, body %s", method, path, w.Code, want, w.Body.String())
	}
	if (want == 401 || want == 403) && len(approval) == 0 {
		if w.Body.Len() != 0 {
			t.Fatal("access denial disclosed data")
		}
	}
	return w.Body.String()
}
func photoJSON(t *testing.T, data string, v any) {
	t.Helper()
	if err := json.Unmarshal([]byte(data), v); err != nil {
		t.Fatal(err)
	}
}

func TestProfilePhotosPostgresFT005AC001(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.Up(db, "../migrations"); err != nil {
			return err
		}
		if _, err = db.Exec(`INSERT INTO accounts(telegram_id) VALUES(8111),(8222),(8333);
INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),now() FROM accounts;
INSERT INTO account_sessions SELECT sha256(k::bytea),account_id,channel,device_hash,now(),now()+interval '1 day',null FROM account_devices JOIN (VALUES(1,'owner'),(1,'owner2'),(2,'relative'),(3,'outsider')) AS fixture(id,k) ON account_id=id;
INSERT INTO family_trees VALUES ('home'),('away');
INSERT INTO people VALUES ('ali'),('jam'),('stranger');
INSERT INTO cards(id,tree_id,person_id,name) VALUES ('a','home','ali','Али'),('j','home','jam','Джамшед'),('s','away','stranger','ЧУЖОЕ');
INSERT INTO tree_memberships VALUES(1,'home'),(2,'home'),(3,'away');
INSERT INTO tree_bindings VALUES(1,'home','ali'),(2,'home','jam'),(3,'away','stranger');`); err != nil {
			return err
		}
		store := &photoFixtureStore{objects: map[string][]byte{}, removed: map[string]bool{}}
		accounts := access.NewService(db, "", "", "")
		mux := http.NewServeMux()
		service := RegisterWithProfilePhotos(mux, db, accounts, store)
		path := "/api/tree/cards/a/private-photos"
		scope := "?treeId=home&viewerPersonId=ali"
		bodyScope := `{"treeId":"home","viewerPersonId":"ali"}`
		data := testPhotoPNG(t)
		sum := sha256.Sum256(data)
		start := func(id string) string {
			return fmt.Sprintf(`{"treeId":"home","viewerPersonId":"ali","uploadId":%q,"size":%d,"sha256":%q,"contentType":"image/png"}`, id, len(data), hex.EncodeToString(sum[:]))
		}
		upload := func(id string) ProfilePhotoUploadResult {
			var r ProfilePhotoUploadResult
			photoJSON(t, photoReq(t, mux, "owner", "POST", path+"/uploads", start(id), 200), &r)
			return r
		}
		confirm := func(id string) string {
			var r struct{ MaterialID string }
			photoJSON(t, photoReq(t, mux, "owner", "POST", path+"/uploads/"+id+"/confirm", bodyScope, 200), &r)
			return r.MaterialID
		}
		first := upload("same-id")
		if first.UploadURL == "" {
			t.Fatal("no upload permission")
		}
		// Network response lost after object upload; retry returns one material.
		store.objects[first.UploadURL] = data
		material := confirm("same-id")
		if material == "" || confirm("same-id") != material || upload("same-id").MaterialID != material {
			t.Fatal("non-idempotent confirmation")
		}
		second := upload("browser-closed")
		store.objects[second.UploadURL] = data
		// No client confirm: restart-equivalent new service completes pending DB work.
		worker := NewProfilePhotos(db, accounts, store)
		if err = worker.Sweep(t.Context()); err != nil {
			return err
		}
		if workerID := confirm("browser-closed"); workerID == "" || workerID == material {
			t.Fatal("background finalization did not save distinct material")
		}
		var list struct{ Photos []PrivatePhoto }
		photoJSON(t, photoReq(t, mux, "owner2", "GET", path+scope, "", 200), &list)
		if len(list.Photos) != 2 {
			t.Fatalf("photos %v", list.Photos)
		}
		var original map[string]string
		photoJSON(t, photoReq(t, mux, "owner", "GET", path+"/"+material+scope, "", 200), &original)
		if original["url"] != "original:"+first.UploadURL {
			t.Fatal("wrong original")
		}
		for _, key := range []string{"relative", "outsider", ""} {
			status := 403
			if key == "" {
				status = 401
			}
			photoReq(t, mux, key, "GET", path+scope, "", status)
			photoReq(t, mux, key, "GET", path+"/"+material+scope, "", status)
			photoReq(t, mux, key, "POST", path+"/uploads", start("attack"), status)
			photoReq(t, mux, key, "POST", path+"/uploads/same-id/confirm", bodyScope, status)
		}
		photoReq(t, mux, "relative", "GET", path+"?treeId=home&viewerPersonId=jam", "", 403)
		photoReq(t, mux, "owner", "GET", strings.Replace(path, "/a/", "/j/", 1)+scope, "", 403)
		bearer := httptest.NewRequest("GET", path+scope, nil)
		bearer.Header.Set("Authorization", "Bearer owner")
		bearer.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: "owner"})
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, bearer)
		if w.Code != 401 || w.Body.Len() != 0 {
			t.Fatal("bearer received site photos")
		}
		// Missing before expiry is ambiguous; after expiry only the terminal
		// cancellation may unlock the UI. Reusing the same ID cannot mint a key.
		upload("expired-missing")
		pendingResponse := photoReq(t, mux, "owner", "POST", path+"/uploads/expired-missing/confirm", bodyScope, 409)
		if !strings.Contains(pendingResponse, "photo_pending") {
			t.Fatal("missing pending code")
		}
		if _, err = db.Exec(`UPDATE profile_photo_uploads SET write_until=now()-interval '1 second' WHERE upload_id='expired-missing'`); err != nil {
			return err
		}
		terminal := photoReq(t, mux, "owner", "POST", path+"/uploads/expired-missing/confirm", bodyScope, 409)
		if !strings.Contains(terminal, "photo_conflict") {
			t.Fatal("missing terminal code")
		}
		repeated := photoReq(t, mux, "owner", "POST", path+"/uploads", start("expired-missing"), 409)
		if !strings.Contains(repeated, "photo_conflict") {
			t.Fatal("terminal ID revived")
		}

		// Owner later loses original permission; cancelled intent cannot be restored.
		pending := upload("revoked")
		store.objects[pending.UploadURL] = data
		if _, err = db.Exec(`UPDATE account_sessions SET revoked_at=now() WHERE session_hash=sha256('owner'::bytea); UPDATE profile_photo_uploads SET write_until=now()-interval '1 second', next_check_at=now()-interval '1 second' WHERE upload_id='revoked'`); err != nil {
			return err
		}
		photoReq(t, mux, "owner", "GET", path+scope, "", 401)
		photoReq(t, mux, "owner", "POST", path+"/uploads/same-id/confirm", bodyScope, 401)
		photoReq(t, mux, "relative", "POST", path+"/uploads/revoked/confirm", bodyScope, 403)
		if err = service.Sweep(t.Context()); err != nil {
			return err
		}
		if _, err = db.Exec(`UPDATE profile_photo_uploads SET next_check_at=now()-interval '1 second' WHERE upload_id='revoked'`); err != nil {
			return err
		}
		if err = service.Sweep(t.Context()); err != nil {
			return err
		}
		if !store.removed[pending.UploadURL] || store.removed[first.UploadURL] || store.removed[second.UploadURL] {
			t.Fatal("cleanup wrong material")
		}
		var ready, count, revision int
		var name, author, purpose, hash string
		if err = db.QueryRow(`SELECT count(*) FILTER(WHERE state='ready'),count(*) FROM profile_photo_uploads`).Scan(&ready, &count); err != nil {
			return err
		}
		if err = db.QueryRow(`SELECT name,revision FROM cards WHERE id='a'`).Scan(&name, &revision); err != nil {
			return err
		}
		if err = db.QueryRow(`SELECT author_person_id,purpose,encode(sha256,'hex') FROM profile_photo_uploads WHERE id=$1`, material).Scan(&author, &purpose, &hash); err != nil {
			return err
		}
		if ready != 2 || count != 4 || name != "Али" || revision != 1 || author != "ali" || purpose != privatePhotoPurpose || hash != hex.EncodeToString(sum[:]) {
			t.Fatalf("incorrect durable state %d %d %s %d %s %s", ready, count, name, revision, author, purpose)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
