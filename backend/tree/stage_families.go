package tree

import (
	"context"
	"database/sql"
	"fmt"

	"rodnik/access"
)

// Member positions are permanent keys, independent of edits to names and links.
func PrepareStageFamilies(ctx context.Context, db *sql.DB, accounts *access.Service) error {
	families := [2][8]string{
		{"Малика", "Алишер", "Рано", "Фарид", "Нигина", "Ширин", "Саид", "Умар"},
		{"Вера", "Иван", "Надежда", "Лев", "Ольга", "Дарья", "Пётр", "Анна"},
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	q := New(tx)
	for f, names := range families {
		treeID := fmt.Sprintf("stage-family-%d", f+1)
		created, err := q.CreateStageFamily(ctx, treeID)
		if err != nil {
			return err
		}
		var people [8]string
		for i, name := range names {
			key := 8*f + i + 1
			personID := fmt.Sprintf("stage-person-%d", key)
			people[i] = personID
			if created == 1 {
				if err = q.CreateStagePerson(ctx, personID); err != nil {
					return err
				}
				if _, err = q.CreateCard(ctx, CreateCardParams{TreeID: treeID, PersonID: personID, Name: name}); err != nil {
					return err
				}
			}
			if _, err = accounts.PrepareStageMember(ctx, tx, key, treeID, personID); err != nil {
				return err
			}
		}
		if created == 1 {
			for _, link := range [][2]int{{0, 2}, {1, 2}, {0, 3}, {1, 3}, {2, 4}, {2, 5}, {3, 6}, {3, 7}} {
				if err = q.CreateParentLink(ctx, CreateParentLinkParams{TreeID: treeID, ParentID: people[link[0]], ChildID: people[link[1]]}); err != nil {
					return err
				}
			}
		}
	}
	return tx.Commit()
}
