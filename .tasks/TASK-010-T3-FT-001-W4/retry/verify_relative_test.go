package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"rodnik/internal/testpostgres"
	"rodnik/tree"
	"slices"
	"strings"
	"testing"
)

func TestVerifyRelative010(t *testing.T) {
	var socket string
	err := testpostgres.WithCluster(func(dir string) error {
		socket = dir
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
		h := stageRoutes(db, t.TempDir())
		const root = "/api/tree"
		const path = root + "/cards"
		read := func(key string) tree.FamilyTree {
			var response struct{ Tree tree.FamilyTree }
			if err := json.Unmarshal([]byte(treeRequest(t, h, key, "GET", root, "", 200)), &response); err != nil {
				t.Fatal(err)
			}
			return response.Tree
		}
		treeRequest(t, h, "mobile", "POST", root, `{"name":"Саид"}`, 200)
		treeRequest(t, h, "other", "POST", root, `{"name":"Саид"}`, 200)
		before, other := read("desktop"), read("other")
		bind := func(id, body string) string {
			return fmt.Sprintf(`{"treeId":%q,%s`, id, body[1:])
		}
		add := func(body string) tree.FamilyCard {
			body = bind(before.TreeId, body)
			var a tree.RelativeAdded
			if err := json.Unmarshal([]byte(treeRequest(t, h, "mobile", "POST", path, body, 200)), &a); err != nil {
				t.Fatal(err)
			}
			return a.Card
		}
		first := add(`{"name":"Саид"}`)
		mid := add(fmt.Sprintf(`{"parentId":%q}`, first.PersonId))
		last := add(fmt.Sprintf(`{"parentId":%q, "name":"Ёдгор","variants":["Ёдгорҷон","Yodgor"]}`, mid.PersonId))
		if first.PersonId == before.PersonId || first.PersonId == other.PersonId || mid.Name != "" || first.Name != "Саид" || last.Name != "Ёдгор" || !slices.Equal(last.Variants, []string{"Ёдгорҷон", "Yodgor"}) {
			t.Fatal("bad names, variants, or identifiers")
		}
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		graph := read("desktop")
		if len(graph.Cards) != 4 || len(graph.Links) != 2 || !slices.Contains(graph.Links, tree.ParentLink{ParentId: first.PersonId, ChildId: mid.PersonId}) || !slices.Contains(graph.Links, tree.ParentLink{ParentId: mid.PersonId, ChildId: last.PersonId}) {
			t.Fatal("wrong graph")
		}
		snap := func() string {
			conn, err := testpostgres.Open(dir)
			if err != nil {
				t.Fatal(err)
			}
			defer conn.Close()
			q := tree.New(conn)
			cards, err := q.FamilyCards(t.Context(), before.TreeId)
			if err != nil {
				t.Fatal(err)
			}
			links, err := q.FamilyLinks(t.Context(), before.TreeId)
			if err != nil {
				t.Fatal(err)
			}
			if len(cards) != 4 || len(links) != 2 {
				t.Fatal("partial writes")
			}
			var total int
			if err := conn.QueryRow("select count(*) from people").Scan(&total); err != nil || total != 5 {
				t.Fatal("extra person", total, err)
			}
			var out string
			err = conn.QueryRow(`SELECT jsonb_build_array(
  (SELECT jsonb_agg(p ORDER BY id) FROM people p),
  (SELECT jsonb_agg(c ORDER BY id) FROM cards c),
  (SELECT jsonb_agg(l ORDER BY parent_id,child_id) FROM parent_links l),
  (SELECT jsonb_agg(b ORDER BY account_id) FROM tree_bindings b),
  (SELECT jsonb_agg(m ORDER BY account_id) FROM tree_memberships m))::text`).Scan(&out)
			if err != nil {
				t.Fatal(err)
			}
			return out
		}
		baseline := snap()
		t.Log("PG snapshot", baseline)
		deny := func(key, body, header string, status int) {
			if !strings.Contains(body, `"treeId"`) {
				id := before.TreeId
				if key == "other" {
					id = other.TreeId
				}
				body = bind(id, body)
			}
			r := httptest.NewRequest("POST", path, strings.NewReader(body))
			r.Header.Set("Content-Type", "application/json")
			if header != "" {
				r.Header.Set("X-Rodnik", header)
			}
			if key != "" {
				r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: key})
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != status || w.Body.Len() != 0 || snap() != baseline {
				t.Fatal("unexpected response or stored changes", w.Code, w.Body)
			}
			t.Log("rejected", body, status, "DB unchanged")
		}
		for _, body := range []string{`{"name":"Гулнора","variants":["Gulnora"]}`, fmt.Sprintf(`{"childId":%q}`, mid.PersonId), fmt.Sprintf(`{"parentId":%q}`, last.PersonId)} {
			deny("other", bind(before.TreeId, body), "1", 403)
		}
		deny("desktop", bind(other.TreeId, `{"name":"Гулнора"}`), "1", 403)
		deny("desktop", bind("", `{"name":"Гулнора"}`), "1", 400)
		deny("other", fmt.Sprintf(`{"treeId":%q,"treeId":%q,"name":"Гулнора"}`, before.TreeId, other.TreeId), "1", 400)
		deny("mobile", `{"name":"   "}`, "1", 400)
		deny("mobile", fmt.Sprintf(`{"name":"Дилбар","parentId":%q}`, other.PersonId), "1", 403)
		deny("other", fmt.Sprintf(`{"name":"Дилбар","childId":%q}`, mid.PersonId), "1", 403)
		deny("mobile", `{"name":"Дилбар"}`, "", 403)
		deny("", `{"name":"Дилбар"}`, "1", 401)
		_, err = db.Exec(`CREATE FUNCTION reject_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'cancel commit'; END $$;
 CREATE CONSTRAINT TRIGGER reject_commit AFTER INSERT ON parent_links DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reject_commit()`)
		if err != nil {
			return err
		}
		deny("desktop", fmt.Sprintf(`{"name":"Дилбар","parentId":%q}`, last.PersonId), "1", 503)
		treeRequest(t, h, "mobile", "POST", "/api/access/logout", "", 204)
		deny("mobile", fmt.Sprintf(`{"childId":%q}`, mid.PersonId), "1", 401)
		if _, err = db.Exec("DELETE FROM tree_bindings WHERE account_id=1"); err != nil {
			return err
		}
		baseline = snap()
		deny("desktop", `{"name":"Дилбар"}`, "1", 403)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(socket); !os.IsNotExist(err) {
		t.Fatal("cluster not cleaned up")
	}
	t.Log("cluster removed")
}
