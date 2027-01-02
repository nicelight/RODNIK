// Attach to cmd/rodnik with go test -overlay. See README.md.
package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
	"time"

	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

// Same IDs, edges and repeated marriages as BenchmarkShortestPathFT004.
const kinshipFixture = `
CREATE TEMP TABLE nodes AS
SELECT i, lpad(i::text,8,'0') AS id FROM generate_series(0,%d-1) AS i;
INSERT INTO family_trees VALUES ('home');
INSERT INTO people SELECT id FROM nodes;
INSERT INTO cards(id, tree_id, person_id, name)
SELECT id, 'home', id, 'Человек ' || id FROM nodes;
INSERT INTO tree_memberships VALUES (1,'home');
INSERT INTO tree_bindings VALUES (1,'home','00000000');
INSERT INTO parent_links(tree_id, parent_id, child_id, certainty, role)
SELECT 'home',lpad((i/2)::text,8,'0'),id,'confirmed','primary' FROM nodes WHERE i>0
UNION ALL
SELECT 'home',lpad((i/4)::text,8,'0'),id,'unconfirmed','primary' FROM nodes WHERE i>7 AND mod(i,13)=0;
INSERT INTO marriages(id,tree_id,first_id,second_id,active)
SELECT prefix||id,'home',lpad((i-2)::text,8,'0'),id,active
FROM nodes CROSS JOIN (VALUES ('old',false),('new',true)) AS m(prefix,active)
WHERE i>3 AND mod(i,7)=0;
ANALYZE cards; ANALYZE parent_links; ANALYZE marriages;`

func TestLocalKinshipMeasure(t *testing.T) {
	for _, n := range []int{1000, 10000, 100000} {
		t.Run(fmt.Sprint(n), func(t *testing.T) {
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
				if _, err = db.Exec(fmt.Sprintf(kinshipFixture, n)); err != nil {
					return err
				}
				h := stageRoutes(db, t.TempDir())
				path := fmt.Sprintf("/api/tree/kinship?treeId=home&firstId=%08d&secondId=%08d", n-1, n-2)
				var graph, handler []time.Duration
				var count [3]int
				for i := 0; i <= 5; i++ {
					ctx := t.Context()
					tx, err := db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
					if err != nil {
						return err
					}
					q := tree.New(tx)
					start := time.Now()
					people, e1 := q.KinshipPeople(ctx, "home")
					links, e2 := q.FamilyLinks(ctx, "home")
					unions, e3 := q.FamilyMarriages(ctx, "home")
					g := time.Since(start)
					if err = tx.Rollback(); err != nil {
						return err
					}
					if e1 != nil || e2 != nil || e3 != nil {
						return fmt.Errorf("graph: %v %v %v", e1, e2, e3)
					}
					count = [3]int{len(people), len(links), len(unions)}
					if count != [3]int{n, n - 1 + (n-1)/13, 2 * ((n - 1) / 7)} {
						return fmt.Errorf("unexpected counts %v", count)
					}

					r := httptest.NewRequest("GET", path, nil)
					r.AddCookie(&http.Cookie{Name: "__Host-rodnik-session", Value: "mobile"})
					r.Header.Set("X-Rodnik", "1")
					w := httptest.NewRecorder()
					start = time.Now()
					h.ServeHTTP(w, r)
					d := time.Since(start)
					var p tree.KinshipPath
					if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &p) != nil || p.Kind != "found" || len(p.Nodes) < 2 ||
						p.Nodes[0].PersonId != fmt.Sprintf("%08d", n-1) || p.Nodes[len(p.Nodes)-1].PersonId != fmt.Sprintf("%08d", n-2) {
						return fmt.Errorf("unexpected response %d %s", w.Code, w.Body)
					}
					if i > 0 {
						graph = append(graph, g)
						handler = append(handler, d)
					}
				}
				slices.Sort(graph)
				slices.Sort(handler)
				t.Logf("rows=%v total=%d graph=%v handler=%v", count, count[0]+count[1]+count[2], graph, handler)
				return nil
			})
			if err != nil {
				t.Fatal(err)
			}
		})
	}
}
