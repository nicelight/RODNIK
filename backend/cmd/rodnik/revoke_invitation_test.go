package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func TestRevokeInvitationFT002AC002(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = migrateStage(db, "../../migrations"); err != nil {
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
          INSERT INTO tree_bindings VALUES(1,'f','founder'),(2,'f','member');
          INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash,state) VALUES
          ('used','tree','f','c3','free',1,sha256('used'::bytea),'used'),
          ('interview','interview','f','c3','free',1,sha256('interview'::bytea),'active');`); err != nil {
			return err
		}
		snapshot := func() string {
			t.Helper()
			var data string
			if err := db.QueryRow(`SELECT jsonb_build_object(
              'trees',(SELECT jsonb_agg(to_jsonb(family_trees) ORDER BY id) FROM family_trees),
              'people',(SELECT jsonb_agg(to_jsonb(people) ORDER BY id) FROM people),
              'cards',(SELECT jsonb_agg(to_jsonb(cards) ORDER BY id) FROM cards),
              'memberships',(SELECT jsonb_agg(to_jsonb(tree_memberships) ORDER BY account_id,tree_id) FROM tree_memberships),
              'bindings',(SELECT jsonb_agg(to_jsonb(tree_bindings) ORDER BY account_id,tree_id) FROM tree_bindings),
              'links',(SELECT jsonb_agg(to_jsonb(parent_links) ORDER BY tree_id,parent_id,child_id) FROM parent_links),
              'marriages',(SELECT jsonb_agg(to_jsonb(marriages) ORDER BY id) FROM marriages)
            )::text`).Scan(&data); err != nil {
				t.Fatal(err)
			}
			return data
		}
		before := snapshot()
		h := stageRoutes(db, t.TempDir())
		request := func(key, method, path, body string, want int) *httptest.ResponseRecorder {
			t.Helper()
			r := httptest.NewRequest(method, path, strings.NewReader(body))
			if key != "" {
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
			}
			r.Header.Set("Content-Type", "application/json")
			r.Header.Set("X-Rodnik", "1")
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != want {
				t.Fatalf("%s: got %d want %d", method, w.Code, want)
			}
			if want >= 400 && method == "POST" {
				var problem map[string]string
				if json.Unmarshal(w.Body.Bytes(), &problem) != nil || len(problem) != 1 || len(problem["feedbackKey"]) != 43 {
					t.Fatal("unexpected error data")
				}
			} else if want >= 400 && w.Body.Len() != 0 {
				t.Fatal("unexpected listing error data")
			}
			return w
		}
		issue := func(key string) string {
			w := request(key, "POST", "/api/tree/invitations", `{"treeId":"f","cardId":"c3"}`, 201)
			var result tree.InvitationIssued
			if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil || result.Id == "" {
				t.Fatal("invalid issued response")
			}
			return result.Id
		}
		a, b := issue("mobile"), issue("other")
		if a == b {
			t.Fatal("same invitation ID")
		}
		h = stageRoutes(db, t.TempDir())
		list := func(key, want string) {
			w := request(key, "GET", "/api/access/invitations?treeId=f&cardId=c3", "", 200)
			var ids []string
			if err := json.Unmarshal(w.Body.Bytes(), &ids); err != nil {
				t.Fatal("invalid list response")
			}
			if want == "" {
				if len(ids) != 0 || ids == nil {
					t.Fatal("expected empty ID array")
				}
			} else if len(ids) != 1 || ids[0] != want {
				t.Fatal("unexpected own active IDs")
			}
		}
		revoke := func(key, id string, want int) {
			w := request(key, "POST", "/api/access/invitations/revoke", fmt.Sprintf(`{"id":%q}`, id), want)
			if want == 204 && w.Body.Len() != 0 {
				t.Fatal("unexpected revoke data")
			}
		}
		list("desktop", a)
		list("other", b)
		request("desktop", "GET", "/api/access/invitations?treeId=away&cardId=c4", "", 403)
		request("", "GET", "/api/access/invitations?treeId=f&cardId=c3", "", 401)
		revoke("other", a, 403)
		revoke("desktop", "used", 403)
		revoke("desktop", "interview", 403)
		revoke("", a, 401)
		list("desktop", a)
		list("other", b)
		revoke("desktop", a, 204)
		revoke("desktop", a, 403)
		list("desktop", "")
		list("other", b)
		request("other", "POST", "/api/access/logout", "", 204)
		revoke("other", b, 401)
		request("other", "GET", "/api/access/invitations?treeId=f&cardId=c3", "", 401)
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		for id, want := range map[string]string{a: "revoked", b: "active", "used": "used", "interview": "active"} {
			var state string
			if err := fresh.QueryRow("SELECT state FROM invitations WHERE id=$1", id).Scan(&state); err != nil || state != want {
				t.Fatal("unexpected persisted invitation state")
			}
		}
		if snapshot() != before {
			t.Fatal("family data changed")
		}
		t.Log("sender-only revoke persisted; other and used/interview unchanged; both families unchanged")
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
