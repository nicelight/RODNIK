package main

import (
	"context"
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
	"rodnik/tree"
)

type previewSigner struct {
	calls int
	key   string
	ttl   time.Duration
}

func (s *previewSigner) SignThumbnail(_ context.Context, key string, ttl time.Duration) (string, error) {
	s.calls++
	s.key = key
	s.ttl = ttl
	return "https://test-storage.invalid/thumb.png", nil
}

func TestPreviewInvitationFT002AC006(t *testing.T) {
	for _, upgrade := range []bool{false, true} {
		t.Run(fmt.Sprintf("upgrade=%t", upgrade), func(t *testing.T) {
			err := testpostgres.WithCluster(func(dir string) error {
				db, err := testpostgres.Open(dir)
				if err != nil {
					return err
				}
				defer db.Close()
				if upgrade {
					if err = goose.UpTo(db, "../../migrations", 7); err != nil {
						return err
					}
				} else if err = migrateStage(db, "../../migrations"); err != nil {
					return err
				}
				if err = seedSessions(db); err != nil {
					return err
				}
				if _, err = db.Exec(`INSERT INTO family_trees VALUES('f');
    INSERT INTO people VALUES('lola'),('parent'),('grand');
    INSERT INTO cards(id,tree_id,person_id,name) VALUES('l','f','lola','Лола'),('p','f','parent','Родитель'),('g','f','grand','Дедушка');
    INSERT INTO parent_links VALUES('f','grand','parent'),('f','parent','lola');
    INSERT INTO tree_memberships VALUES(1,'f');
    INSERT INTO tree_bindings VALUES(1,'f','lola');`); err != nil {
					return err
				}
				if upgrade {
					if err = migrateStage(db, "../../migrations"); err != nil {
						return err
					}
				}
				if _, err = db.Exec(`UPDATE cards SET gender='female',thumbnail_key='sender-thumb',portrait_manual=true WHERE id='l';
   UPDATE cards SET gender='male',thumbnail_key='target-thumb',portrait_manual=true WHERE id='g';
   INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash) VALUES
    ('valid','tree','f','g','grand',1,sha256('fixture-token'::bytea)),
    ('interview','interview','f','g','grand',1,sha256('fixture-interview'::bytea));`); err != nil {
					return err
				}
				signer := &previewSigner{}
				accounts := access.NewService(db, "", "", "")
				mux := http.NewServeMux()
				access.Register(mux, accounts)
				tree.RegisterWithThumbnailSigner(mux, db, accounts, signer)
				post := func(router http.Handler, key, body string, want int) []byte {
					t.Helper()
					r := httptest.NewRequest("POST", "/api/tree/invitations/preview", strings.NewReader(body))
					r.Header.Set("X-Rodnik", "1")
					r.Header.Set("Content-Type", "application/json")
					if key != "" {
						r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
					}
					w := httptest.NewRecorder()
					router.ServeHTTP(w, r)
					if w.Code != want {
						t.Fatalf("preview status %d want %d", w.Code, want)
					}
					return w.Body.Bytes()
				}
				const valid = `{"token":"fixture-token"}`
				raw := post(mux, "other", valid, 200)
				var preview tree.InvitationPreview
				if json.Unmarshal(raw, &preview) != nil || preview.InviterName == nil || *preview.InviterName != "Лола" || preview.InviterRole == nil || *preview.InviterRole != "granddaughter" || preview.RecipientRole == nil || *preview.RecipientRole != "grandfather" || preview.ThumbnailUrl == nil || signer.key != "sender-thumb" || signer.ttl != 5*time.Minute {
					t.Fatal("preview facts mismatch")
				}
				var fields map[string]any
				if json.Unmarshal(raw, &fields) != nil || len(fields) != 4 {
					t.Fatal("leaked or missing fields")
				}
				post(mux, "", valid, 401)
				post(mux, "mobile", valid, 409)
				post(mux, "other", `{"token":"fixture-interview"}`, 403)
				post(mux, "other", `{"token":"missing"}`, 403)
				post(mux, "other", `{"token":"fixture-token","photoId":"target-thumb"}`, 400)
				post(mux, "other", `{"token":"fixture-token","objectKey":"sender-original"}`, 400)
				post(mux, "other", `{"token":"fixture-token","variant":"original"}`, 400)
				post(mux, "other", `{"token":"fixture-token","cardId":"g"}`, 400)
				if signer.calls != 1 {
					t.Fatal("signed unauthorized resource")
				}
				noSigner := http.NewServeMux()
				tree.Register(noSigner, db, accounts)
				post(noSigner, "other", valid, 503)
				if _, err = db.Exec("UPDATE cards SET thumbnail_key=NULL,gender=NULL WHERE id='l'"); err != nil {
					return err
				}
				raw = post(noSigner, "other", valid, 200)
				fields = nil
				if json.Unmarshal(raw, &fields) != nil || len(fields) != 1 || fields["inviterName"] != "Лола" {
					t.Fatal("neutral preview leaked or fabricated facts")
				}
				var state string
				var members int
				if err = db.QueryRow("SELECT state,(SELECT count(*) FROM tree_memberships) FROM invitations WHERE id='valid'").Scan(&state, &members); err != nil {
					return err
				}
				if state != "active" || members != 1 {
					t.Fatal("preview changed rights")
				}
				if _, err = db.Exec("UPDATE invitations SET state='revoked' WHERE id='valid'"); err != nil {
					return err
				}
				post(mux, "other", valid, 403)
				if signer.calls != 1 {
					t.Fatal("signed revoked invitation")
				}
				return nil
			})
			if err != nil {
				t.Fatal(err)
			}
		})
	}
}
