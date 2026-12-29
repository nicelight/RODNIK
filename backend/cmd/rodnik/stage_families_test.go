package main

import (
	"crypto/rand"
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/pressly/goose/v3"
	"rodnik/access"
	"rodnik/internal/testpostgres"
	"rodnik/tree"
)

func stageRoutes(db *sql.DB, static string) *http.ServeMux {
	h, err := initializeStage(db, static, "", "")
	if err != nil {
		panic(err)
	}
	return h
}

func TestStageFamilies(t *testing.T) {
	logins := make([]string, 16)
	for i := range logins {
		logins[i] = rand.Text()
	}
	password := rand.Text()
	names := strings.Join(logins, ",")
	t.Setenv("ADMIN_PASSWORD", rand.Text())
	t.Setenv("ADMIN_LOGIN", rand.Text())
	t.Setenv("TELEGRAM_CLIENT_ID", "")
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = migrateStage(db, "../../migrations"); err != nil {
			return err
		}
		t.Run("stage preparation and sign in", func(t *testing.T) {
			static := t.TempDir()
			exec := func(query string) {
				t.Helper()
				if _, err := db.Exec(query); err != nil {
					t.Fatal(err)
				}
			}
			snapshot := func() string {
				t.Helper()
				var all strings.Builder
				for _, table := range []string{"family_trees", "people", "cards", "parent_links", "accounts", "tree_memberships", "tree_bindings", "account_sessions", "admin_sessions"} {
					var rows string
					if err := db.QueryRow("SELECT coalesce(jsonb_agg(x ORDER BY to_jsonb(x))::text,'[]') FROM " + table + " x").Scan(&rows); err != nil {
						t.Fatal(err)
					}
					all.WriteString(rows)
				}
				return all.String()
			}
			reject := func(settings string) {
				t.Helper()
				before := snapshot()
				if _, err := initializeStage(db, static, settings, password); err == nil || snapshot() != before {
					t.Fatal("expected rejection without partial writes")
				}
			}
			exec("ALTER TABLE accounts ADD CONSTRAINT fail_second CHECK(stage_key<>12)")
			reject(names)
			exec("ALTER TABLE accounts DROP CONSTRAINT fail_second")
			reject(strings.Replace(names, logins[0], logins[1], 1))
			h, err := initializeStage(db, static, names, password)
			if err != nil {
				t.Fatal(err)
			}
			var complete bool
			if err = db.QueryRow(`SELECT (SELECT count(*) FROM family_trees)=2
 AND (SELECT count(*) FROM people)=16 AND (SELECT count(*) FROM cards)=16
 AND (SELECT count(*) FROM parent_links)=16
 AND (SELECT count(*) FROM accounts)=16
 AND (SELECT count(*) FROM tree_memberships)=16
 AND (SELECT count(*) FROM tree_bindings)=16
 AND NOT EXISTS(SELECT FROM account_sessions) AND NOT EXISTS(SELECT FROM admin_sessions)`).Scan(&complete); err != nil || !complete {
				t.Fatal("incomplete preparation", err)
			}
			exec("UPDATE cards SET name='Исправлено', revision=2 WHERE person_id='stage-person-1'")
			before := snapshot()
			if err = migrateStage(db, "../../migrations"); err != nil {
				t.Fatal(err)
			}
			fresh, err := testpostgres.Open(dir)
			if err != nil {
				t.Fatal(err)
			}
			defer fresh.Close()
			if _, err = initializeStage(fresh, static, names, password); err != nil || snapshot() != before {
				t.Fatal("repeat changed state", err)
			}
			cards, err := tree.New(fresh).FamilyCards(t.Context(), "stage-family-1")
			if err != nil || len(cards) != 8 {
				t.Fatal("missing family", err)
			}
			edited := false
			for _, card := range cards {
				if card.PersonID == "stage-person-1" && card.Name == "Исправлено" && card.Revision == 2 {
					edited = true
				}
			}
			if !edited {
				t.Fatal("lost edit")
			}
			const path = "/api/access/stage"
			body := fmt.Sprintf(`{"login":%q,"password":%q}`, logins[0], password)
			request(t, routes(db, static), "POST", path, body, "1", 405)
			request(t, stageRoutes(db, static), "POST", path, body, "1", 404)
			request(t, h, "POST", path, body, "", 403)
			request(t, h, "POST", path, strings.Replace(body, password, rand.Text(), 1), "1", 401)
			request(t, h, "POST", path, strings.Replace(body, logins[0], rand.Text(), 1), "1", 401)
			if snapshot() != before {
				t.Fatal("state changed on refusal")
			}
			for _, name := range logins {
				request(t, h, "POST", path, strings.Replace(body, logins[0], name, 1), "1", 204)
			}
			logins[0], logins[8] = logins[8], logins[0]
			reject(strings.Join(logins, ","))
			exec(`INSERT INTO people(id) VALUES ('other');
 INSERT INTO cards(tree_id,person_id) VALUES ('stage-family-2','other');
 UPDATE tree_bindings SET person_id='other' WHERE person_id='stage-person-16'`)
			reject(names)
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

func TestStageUpgrade(t *testing.T) {
	err := testpostgres.WithCluster(func(dir string) error {
		db, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer db.Close()
		if err = goose.UpTo(db, "../../migrations", 5); err != nil {
			return err
		}
		if err = seedSessions(db); err != nil {
			return err
		}
		_, err = db.Exec(`BEGIN;
 INSERT INTO family_trees VALUES ('original');
 INSERT INTO people VALUES ('a'),('b');
 INSERT INTO cards(id,tree_id,person_id,name) VALUES ('ca','original','a','Рая'),('cb','original','b','Нина');
 INSERT INTO parent_links VALUES ('original','a','b');
 INSERT INTO tree_memberships VALUES (1,'original');
 INSERT INTO tree_bindings VALUES (1,'original','a');
 COMMIT`)
		if err != nil {
			return err
		}
		for range 2 {
			if err = migrateStage(db, "../../migrations"); err != nil {
				return err
			}
		}
		fresh, err := testpostgres.Open(dir)
		if err != nil {
			return err
		}
		defer fresh.Close()
		t.Run("existing family, no stage credentials", func(t *testing.T) {
			ctx := t.Context()
			q := access.New(fresh)
			counts, err := q.CountAccounts(ctx, time.Now())
			if err != nil || counts.Registered != 2 {
				t.Fatal("stage accounts in ordinary database", err)
			}
			account, err := q.FindAccount(ctx, 8111)
			if err != nil || account != 1 {
				t.Fatal("lost Telegram account", err)
			}
			m, err := q.Membership(ctx, account)
			if err != nil || m.PersonID.String != "a" || m.TreeID != "original" {
				t.Fatal("lost binding", err)
			}
			cards, err := tree.New(fresh).FamilyCards(ctx, m.TreeID)
			if err != nil || len(cards) != 2 || cards[0].ID != "ca" || cards[0].Name != "Рая" {
				t.Fatal("lost cards", err)
			}
			links, err := tree.New(fresh).FamilyLinks(ctx, m.TreeID)
			if err != nil || len(links) != 1 || links[0].ParentID != "a" || links[0].ChildID != "b" {
				t.Fatal("lost relationship", err)
			}
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
