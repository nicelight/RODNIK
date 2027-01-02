package tree

import (
	"context"
	"database/sql"
	"encoding/json"
	"strings"
	"unicode/utf8"
)

func (s Service) FindRelative(ctx context.Context, key, treeID, name string) ([]FamilyCard, error) {
	if !validName(treeID) || !validName(name) || !utf8.ValidString(treeID) || !utf8.ValidString(name) {
		return nil, invalidName
	}
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	owner, err := s.access.ForTreeRead(ctx, tx, key, treeID)
	if err != nil {
		return nil, err
	}
	rows, err := New(tx).MatchingCards(ctx, MatchingCardsParams{TreeID: owner.TreeID, Needle: strings.TrimSpace(name)})
	if err != nil {
		return nil, err
	}
	cards := make([]FamilyCard, len(rows))
	for i, row := range rows {
		cards[i] = FamilyCard{Id: row.ID, PersonId: row.PersonID, Name: row.Name, Revision: row.Revision, Portrait: portraitDescriptor(row.PortraitManual, row.PortraitMaterialID, row.ThumbnailKey)}
		s.signCardPortrait(ctx, &cards[i], row.ThumbnailKey)
		if err := json.Unmarshal(row.Variants, &cards[i].Variants); err != nil {
			return nil, err
		}
	}
	return cards, nil
}
