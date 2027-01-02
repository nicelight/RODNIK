package tree

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/access"
	"rodnik/internal/testpostgres"
)

func TestProfilePortraitPostgresFT005AC001(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		// Upgrade legacy thumbnail and preserve existing person/card facts.
		if err = goose.UpTo(db, "../migrations", 18); err != nil {
			return err
		}
		if _, err = db.Exec(`INSERT INTO accounts(telegram_id) VALUES(8111),(8222),(8333),(8444);
INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),now() FROM accounts;
INSERT INTO account_sessions SELECT sha256(k::bytea),account_id,channel,device_hash,now(),now()+interval '1 day',null FROM account_devices JOIN (VALUES(1,'owner'),(1,'owner2'),(2,'relative'),(3,'outsider'),(4,'guest')) AS fixture(id,k) ON account_id=id;
INSERT INTO family_trees VALUES ('home'),('away');
INSERT INTO people VALUES ('ali'),('jam'),('stranger'),('grand');
INSERT INTO cards(id,tree_id,person_id,name,thumbnail_key) VALUES ('a','home','ali','Али','legacy-thumb'),('j','home','jam','Джамшед',NULL),('s','away','stranger','ЧУЖОЕ',NULL),('g','home','grand','Дед',NULL);
INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES ('home','jam','ali'),('home','grand','jam');
INSERT INTO tree_memberships VALUES(1,'home'),(2,'home'),(3,'away');
INSERT INTO tree_bindings VALUES(1,'home','ali'),(2,'home','jam'),(3,'away','stranger');
INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash) VALUES ('portrait-token','tree','home','g','grand',1,sha256('portrait-token-secret'::bytea));`); err != nil {
			return err
		}
		if err = goose.Up(db, "../migrations"); err != nil {
			return err
		}
		store := &photoFixtureStore{objects: map[string][]byte{}, removed: map[string]bool{}}
		accounts := access.NewService(db, "", "", "")
		mux := http.NewServeMux()
		service := RegisterWithProfilePhotos(mux, db, accounts, store)
		path := "/api/tree/cards/a/portrait"
		scope := "?treeId=home&viewerPersonId=ali"
		bodyScope := `{"treeId":"home","viewerPersonId":"ali"}`
		preview := func() InvitationPreview {
			var p InvitationPreview
			photoJSON(t, photoReq(t, mux, "guest", "POST", "/api/tree/invitations/preview", `{"token":"portrait-token-secret"}`, 200), &p)
			return p
		}
		if p := preview(); p.ThumbnailUrl == nil || *p.ThumbnailUrl != "preview:legacy-thumb" {
			t.Fatal("legacy invitation thumbnail not preserved")
		}
		photoReq(t, mux, "owner", "GET", path+"/original"+scope, "", 403)
		data := testPhotoPNG(t)
		sum := sha256.Sum256(data)
		start := func(id string, rev int) string {
			return fmt.Sprintf(`{"treeId":"home","viewerPersonId":"ali","uploadId":%q,"size":%d,"sha256":%q,"contentType":"image/png","revision":%d}`, id, len(data), hex.EncodeToString(sum[:]), rev)
		}
		upload := func(id string, rev int) ProfilePhotoUploadResult {
			var r ProfilePhotoUploadResult
			photoJSON(t, photoReq(t, mux, "owner", "POST", path+"/uploads", start(id, rev), 200), &r)
			return r
		}
		confirm := func(id string) ProfilePhotoUploadResult {
			var r ProfilePhotoUploadResult
			photoJSON(t, photoReq(t, mux, "owner", "POST", path+"/uploads/"+id+"/confirm", bodyScope, 200), &r)
			return r
		}
		// Wrong target / active older relative requiring approval / caller-selected source.
		photoReq(t, mux, "owner", "POST", strings.Replace(path, "/a/", "/j/", 1)+"/uploads", start("bound-other", 1), 403)
		denied := photoReq(t, mux, "owner", "POST", strings.Replace(path, "/a/", "/g/", 1)+"/uploads", start("approval", 1), 403, true)
		if !strings.Contains(denied, "approval_required") {
			t.Fatal("missing approval_required")
		}
		photoReq(t, mux, "owner", "POST", path+"/uploads", strings.TrimSuffix(start("wrong-source", 1), "}")+`,"materialId":"privatePhoto"}`, 400)
		photoReq(t, mux, "outsider", "GET", path+scope, "", 403)
		photoReq(t, mux, "relative", "POST", path+"/uploads", strings.Replace(start("other", 1), `"ali"`, `"jam"`, 1), 403)
		first := upload("first", 1)
		store.objects[first.UploadURL] = data
		// A history insert failure rolls back pointer/revision/receipt together.
		if _, err = db.Exec(`INSERT INTO card_change_history(card_id,revision,field_id,author_id,old_value,new_value) VALUES('a',2,'portrait','ali','null','null')`); err != nil {
			return err
		}
		photoReq(t, mux, "owner", "POST", path+"/uploads/first/confirm", bodyScope, 503)
		var rev int
		var key string
		if err = db.QueryRow(`SELECT revision,thumbnail_key FROM cards WHERE id='a'`).Scan(&rev, &key); err != nil {
			return err
		}
		if rev != 1 || key != "legacy-thumb" {
			t.Fatal("failed history transaction partially applied")
		}
		if _, err = db.Exec(`DELETE FROM card_change_history WHERE card_id='a' AND revision=2 AND field_id='portrait'`); err != nil {
			return err
		}
		applied := confirm("first")
		if applied.Card == nil || applied.AppliedRevision == nil || *applied.AppliedRevision != 2 || applied.Card.Revision != 2 || applied.Card.Portrait == nil || applied.Card.Portrait.MaterialId == nil || *applied.Card.Portrait.MaterialId != applied.MaterialID {
			t.Fatalf("first receipt %+v", applied)
		}
		if p := preview(); p.ThumbnailUrl == nil || *p.ThumbnailUrl != *applied.Card.Portrait.ThumbnailUrl {
			t.Fatal("preview did not use current thumbnail")
		}
		var original map[string]string
		photoJSON(t, photoReq(t, mux, "relative", "GET", path+"/original?treeId=home&viewerPersonId=jam", "", 200), &original)
		if original["url"] != "original:"+first.UploadURL {
			t.Fatal("not current original")
		}
		second := upload("second", 2)
		stale := upload("stale", 2)
		store.objects[second.UploadURL] = data
		worker := NewProfilePhotos(db, accounts, store)
		if err = worker.Sweep(t.Context()); err != nil {
			return err
		}
		applied2 := confirm("second")
		if applied2.AppliedRevision == nil || *applied2.AppliedRevision != 3 || applied2.Card.Revision != 3 {
			t.Fatal("background replacement not applied")
		}
		store.objects[stale.UploadURL] = data
		late := photoReq(t, mux, "owner", "POST", path+"/uploads/stale/confirm", bodyScope, 409)
		if !strings.Contains(late, "photo_conflict") {
			t.Fatal("late revision not terminal")
		}
		var cleared struct{ Card FamilyCard }
		photoJSON(t, photoReq(t, mux, "owner", "POST", path+"/clear", `{"treeId":"home","viewerPersonId":"ali","revision":3}`, 200), &cleared)
		if cleared.Card.Revision != 4 || cleared.Card.Portrait == nil || cleared.Card.Portrait.State != "cleared" || cleared.Card.Portrait.MaterialId != nil {
			t.Fatal("clear did not preserve manual choice")
		}
		replay := confirm("first")
		if replay.MaterialID != applied.MaterialID || *replay.AppliedRevision != 2 || replay.Card.Revision != 4 || replay.Card.Portrait.State != "cleared" {
			t.Fatal("old receipt changed current portrait")
		}
		if p := preview(); p.ThumbnailUrl != nil {
			t.Fatal("cleared thumbnail leaked in invitation")
		}
		photoReq(t, mux, "owner", "GET", path+"/original"+scope, "", 403)
		revoked := upload("revoked", 4)
		store.objects[revoked.UploadURL] = data
		if _, err = db.Exec(`UPDATE account_sessions SET revoked_at=now() WHERE session_hash=sha256('owner'::bytea); UPDATE profile_photo_uploads SET write_until=now()-interval '1 second',next_check_at=now()-interval '1 second' WHERE upload_id IN ('revoked','stale')`); err != nil {
			return err
		}
		photoReq(t, mux, "owner", "POST", path+"/uploads/revoked/confirm", bodyScope, 401)
		if err = service.Sweep(t.Context()); err != nil {
			return err
		}
		if _, err = db.Exec(`UPDATE profile_photo_uploads SET next_check_at=now()-interval '1 second' WHERE upload_id IN ('revoked','stale')`); err != nil {
			return err
		}
		if err = service.Sweep(t.Context()); err != nil {
			return err
		}
		if !store.removed[stale.UploadURL] || !store.removed[revoked.UploadURL] || store.removed[first.UploadURL] || store.removed[second.UploadURL] {
			t.Fatal("cleanup removed registered original or left cancelled")
		}
		// Reopened DB connection verifies durable state and immutable receipt/author.
		reconnect, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer reconnect.Close()
		var ready, hist, count int
		var manual bool
		var name string
		if err = reconnect.QueryRow(`SELECT revision,portrait_manual,name FROM cards WHERE id='a'`).Scan(&rev, &manual, &name); err != nil {
			return err
		}
		if err = reconnect.QueryRow(`SELECT count(*) FROM card_change_history WHERE card_id='a' AND field_id='portrait'`).Scan(&hist); err != nil {
			return err
		}
		if err = reconnect.QueryRow(`SELECT count(*) FILTER(WHERE state='ready' AND author_person_id='ali' AND purpose='profilePortrait' AND sha256=$1),count(*) FROM profile_photo_uploads`, sum[:]).Scan(&ready, &count); err != nil {
			return err
		}
		if rev != 4 || !manual || name != "Али" || hist != 3 || ready != 2 || count != 4 {
			t.Fatalf("wrong durable state rev=%d manual=%t history=%d ready=%d count=%d", rev, manual, hist, ready, count)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
