package main

import (
	"encoding/json"
	"strings"
	"testing"

	"rodnik/internal/testpostgres"
)

func TestIndependentFT004Pair(t *testing.T) {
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
		if _, err = db.Exec(`INSERT INTO family_trees VALUES ('h'),('b');
INSERT INTO people VALUES ('a'),('c'),('x'),('y'),('m'),('p'),('q');
INSERT INTO cards(id,tree_id,person_id,name,gender) VALUES
 ('a','h','a','Тест',NULL),('c','h','c','Имя','female'),
 ('x','h','x','Папа','male'),('y','h','y','Мама','female'),
 ('m','h','m','Наблюдатель',NULL),('p','b','p','Тест',NULL),('q','b','q','Имя',NULL);
INSERT INTO tree_memberships VALUES (1,'h'),(2,'b');
INSERT INTO tree_bindings VALUES (1,'h','m'),(2,'b','p');
INSERT INTO parent_links(tree_id,parent_id,child_id,certainty,role) VALUES
 ('h','y','a','confirmed','primary'), ('h','y','c','confirmed','primary'),
 ('h','x','a','unconfirmed','primary'), ('h','x','c','confirmed','primary'),
 ('b','p','q','confirmed','primary');
INSERT INTO marriages(id,tree_id,first_id,second_id,active) VALUES ('xy','h','x','y',true);`); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		pair := func(key, id, a, b string, status int) string {
			return treeRequest(t, h, key, "GET", "/api/tree/kinship?treeId="+id+"&firstId="+a+"&secondId="+b, "", status)
		}
		check := func(a, b, role, mid, firstCertainty, secondCertainty string) {
			t.Helper()
			raw := pair("mobile", "h", a, b, 200)
			var obj struct {
				Kind, RoleCode string
				Nodes          []struct{ PersonId string }
				Steps          []struct{ Certainty string }
			}
			if json.Unmarshal([]byte(raw), &obj) != nil || obj.Kind != "found" || obj.RoleCode != role ||
				len(obj.Steps) != 2 || len(obj.Nodes) != 3 || strings.Contains(raw, "Наблюдатель") {
				t.Fatalf("bad response %s", raw)
			}
			if obj.Nodes[0].PersonId != a || obj.Nodes[1].PersonId != mid || obj.Nodes[2].PersonId != b ||
				obj.Steps[0].Certainty != firstCertainty || obj.Steps[1].Certainty != secondCertainty {
				t.Fatalf("bad path %s", raw)
			}
		}
		check("a", "c", "sister", "x", "unconfirmed", "confirmed")
		check("c", "a", "sibling", "x", "confirmed", "unconfirmed")
		if _, err = db.Exec("DELETE FROM parent_links WHERE child_id='c' AND parent_id='x'"); err != nil {
			return err
		}
		check("a", "c", "sister", "y", "confirmed", "confirmed")
		pair("other", "b", "p", "q", 200)
		if pair("mobile", "b", "p", "q", 403) != "" || pair("other", "h", "a", "c", 403) != "" {
			t.Fatal("bad forbidden result")
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
