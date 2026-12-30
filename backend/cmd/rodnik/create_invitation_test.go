package main

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/pressly/goose/v3"
	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestCreateInvitationFT002AC005(t *testing.T) {
	for _, upgrade := range []bool{false, true} {
		t.Run(fmt.Sprintf("upgrade=%t", upgrade), func(t *testing.T) {
			err := testpostgres.WithCluster(func(dir string) error {
				db, err := testpostgres.Open(dir)
				if err != nil {
					return err
				}
				defer db.Close()
				if upgrade {
					if err = goose.UpTo(db, "../../migrations", 6); err != nil {
						return err
					}
				} else if err = migrateStage(db, "../../migrations"); err != nil {
					return err
				}
				if err = seedSessions(db); err != nil {
					return err
				}
				if _, err = db.Exec(`INSERT INTO family_trees VALUES ('f'),('away');
                    INSERT INTO people VALUES ('founder'),('member'),('free'),('foreign');
                    INSERT INTO cards(id,tree_id,person_id,name) VALUES
                    ('c1','f','founder','Основатель'),('c2','f','member','Лола'),('c3','f','free','Дедушка'),('c4','away','foreign','Чужой');
                    INSERT INTO tree_memberships VALUES(1,'f'),(2,'f');
                    INSERT INTO tree_bindings VALUES(1,'f','founder'),(2,'f','member');`); err != nil {
					return err
				}
				if upgrade {
					if err = migrateStage(db, "../../migrations"); err != nil {
						return err
					}
				}
				h := stageRoutes(db, t.TempDir())
				post := func(key, body string, want int) tree.InvitationIssued {
					t.Helper()
					r := httptest.NewRequest("POST", "/api/tree/invitations", strings.NewReader(body))
					r.Header.Set("Content-Type", "application/json")
					r.Header.Set("X-Rodnik", "1")
					if key != "" {
						r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
					}
					w := httptest.NewRecorder()
					h.ServeHTTP(w, r)
					if w.Code != want {
						t.Fatalf("invitation status %d want %d", w.Code, want)
					}
					var result tree.InvitationIssued
					if want == 201 {
						if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
							t.Fatal("invalid response")
						}
					}
					return result
				}
				check := func(id, person string, result tree.InvitationIssued) {
					t.Helper()
					var ok bool
					hash := sha256.Sum256([]byte(result.Token))
					if result.Id == "" || len(result.Token) != 43 {
						t.Fatal("invalid invitation shape")
					}
					if err := db.QueryRow(`SELECT EXISTS(SELECT 1 FROM invitations WHERE id=$1 AND purpose='tree' AND tree_id='f' AND card_id=$2 AND person_id=$3 AND sender_id=2 AND token_hash=$4 AND state='active')`, result.Id, id, person, hash[:]).Scan(&ok); err != nil || !ok {
						t.Fatal("invitation facts mismatch")
					}
				}
				free := post("other", `{"treeId":"f","cardId":"c3"}`, 201)
				check("c3", "free", free)
				saved := treeRequest(t, h, "other", "POST", "/api/tree/cards", `{"treeId":"f","name":"Бабушка"}`, 200)
				var added tree.RelativeAdded
				if err = json.Unmarshal([]byte(saved), &added); err != nil {
					return err
				}
				next := post("other", fmt.Sprintf(`{"treeId":"f","cardId":%q}`, added.Card.Id), 201)
				check(added.Card.Id, added.Card.PersonId, next)
				if free.Token == next.Token {
					t.Fatal("repeated token")
				}
				post("other", `{"treeId":"f","cardId":"c1"}`, 403)
				post("other", `{"treeId":"f","cardId":"c4"}`, 403)
				post("other", `{"treeId":"away","cardId":"c4"}`, 403)
				post("other", `{"treeId":"f","cardId":"c3","phone":"123"}`, 400)
				post("", `{"treeId":"f","cardId":"c3"}`, 401)
				if _, err = db.Exec("UPDATE account_sessions SET revoked_at=now() WHERE session_hash=sha256('other'::bytea)"); err != nil {
					return err
				}
				post("other", `{"treeId":"f","cardId":"c3"}`, 401)
				// Re-open the DB connection to verify persistent facts and preserved cards.
				db.Close()
				db, err = testpostgres.Open(dir)
				if err != nil {
					return err
				}
				defer db.Close()
				var inv, cards, members int
				if err = db.QueryRow("SELECT (SELECT count(*) FROM invitations),(SELECT count(*) FROM cards),(SELECT count(*) FROM tree_bindings)").Scan(&inv, &cards, &members); err != nil {
					return err
				}
				if inv != 2 || cards != 5 || members != 2 {
					t.Fatal("unexpected persisted counts")
				}
				return nil
			})
			if err != nil {
				t.Fatal(err)
			}
		})
	}
}
