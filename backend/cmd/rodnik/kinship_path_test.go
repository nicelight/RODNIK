package main

import (
	"encoding/json"
	"strings"
	"testing"

	"rodnik/internal/testpostgres"
)

// Same isolated HTTP fixture before and after the implementation.
func TestKinshipPathFT004(t *testing.T) {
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
		if _, err = db.Exec(`
INSERT INTO family_trees VALUES ('home'),('away');
INSERT INTO people VALUES ('ali'),('father'),('maryam'),('bio'),('otherchild'),('unknown'),('wife'),('former'),('outsider');
INSERT INTO cards(id,tree_id,person_id,name,gender) VALUES
 ('a','home','ali','Али','male'),('f','home','father','Отец','male'),
 ('m','home','maryam','Марьям','female'),('b','home','bio','Биологический родитель','female'),
 ('c','home','otherchild','Другой ребёнок',NULL),('u','home','unknown','Неизвестный',NULL),
 ('w','home','wife','Супруга','female'),('x','home','former','Бывшая супруга','female'),
 ('o','away','outsider','ЧУЖОЕ ИМЯ',NULL);
INSERT INTO parent_links(tree_id,parent_id,child_id,certainty,role) VALUES
 ('home','father','ali','confirmed','primary'),
 ('home','maryam','father','unconfirmed','primary'),
 ('home','bio','ali','confirmed','additionalBiological'),
 ('home','bio','otherchild','confirmed','primary');
INSERT INTO marriages(id,tree_id,first_id,second_id,active) VALUES
 ('old','home','ali','wife',false),('new','home','ali','wife',true),
 ('ended','home','ali','former',false);
INSERT INTO tree_memberships VALUES (1,'home'),(2,'away');
INSERT INTO tree_bindings VALUES (1,'home','ali'),(2,'away','outsider');
`); err != nil {
			return err
		}
		h := stageRoutes(db, t.TempDir())
		type node struct{ PersonId, Name string }
		type step struct {
			FromId, ToId, Direction, Type, Role, Certainty, MarriageId, RoleCode string
			Active                                                               *bool
		}
		type path struct {
			Kind, RoleCode string
			Nodes          []node
			Steps          []step
		}
		request := func(key, tree, first, second string, status int) string {
			t.Helper()
			return treeRequest(t, h, key, "GET", "/api/tree/kinship?treeId="+tree+"&firstId="+first+"&secondId="+second, "", status)
		}
		read := func(first, second, role string, want []string) path {
			t.Helper()
			body := request("mobile", "home", first, second, 200)
			if strings.Contains(body, "outsider") || strings.Contains(body, "ЧУЖОЕ ИМЯ") {
				t.Fatal("foreign data leaked")
			}
			var p path
			if err := json.Unmarshal([]byte(body), &p); err != nil {
				t.Fatalf("invalid path: %s", body)
			}
			if p.Kind != "found" || p.RoleCode != role || len(p.Nodes) != len(want) || len(p.Steps) != len(want)-1 {
				t.Fatalf("path %s→%s: %+v", first, second, p)
			}
			for i, id := range want {
				if p.Nodes[i].PersonId != id || p.Nodes[i].Name == "" {
					t.Fatalf("node %d: %+v", i, p.Nodes[i])
				}
				if i > 0 && (p.Steps[i-1].FromId != want[i-1] || p.Steps[i-1].ToId != id) {
					t.Fatalf("bad step: %+v", p.Steps[i-1])
				}
			}
			return p
		}
		p := read("ali", "maryam", "grandmother", []string{"ali", "father", "maryam"})
		if p.Steps[0].Direction != "parent" || p.Steps[0].RoleCode != "father" || p.Steps[1].Certainty != "unconfirmed" {
			t.Fatalf("ordered facts: %+v", p)
		}
		p = read("maryam", "ali", "grandson", []string{"maryam", "father", "ali"})
		if p.Steps[0].Direction != "child" || p.Steps[0].Certainty != "unconfirmed" {
			t.Fatalf("reverse facts: %+v", p)
		}
		p = read("ali", "bio", "biologicalMother", []string{"ali", "bio"})
		if p.Steps[0].Role != "additionalBiological" {
			t.Fatalf("bio role: %+v", p)
		}
		p = read("ali", "wife", "wife", []string{"ali", "wife"})
		if p.Steps[0].MarriageId != "new" || p.Steps[0].Active == nil || !*p.Steps[0].Active {
			t.Fatalf("active marriage: %+v", p)
		}
		p = read("ali", "former", "formerWife", []string{"ali", "former"})
		if p.Steps[0].MarriageId != "ended" || p.Steps[0].Active == nil || *p.Steps[0].Active {
			t.Fatalf("historical marriage: %+v", p)
		}
		for _, id := range []string{"unknown", "otherchild"} {
			var p path
			body := request("mobile", "home", "ali", id, 200)
			if json.Unmarshal([]byte(body), &p) != nil || p.Kind != "unknown" || p.RoleCode != "" || len(p.Nodes) != 0 || len(p.Steps) != 0 {
				t.Fatalf("unknown: %s", body)
			}
		}
		for _, q := range [][3]string{{"away", "ali", "outsider"}, {"home", "outsider", "ali"}, {"home", "ali", "outsider"}} {
			if request("mobile", q[0], q[1], q[2], 403) != "" {
				t.Fatal("forbidden response not empty")
			}
		}
		request("", "home", "ali", "father", 401)
		request("mobile", "home", "ali", "ali", 400)
		request("mobile", "home", "ali", "", 400)
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
