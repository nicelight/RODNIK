package tree

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"rodnik/access"
	"rodnik/tree/kinship"
)

var revisionConflict = errors.New("revision conflict")

func (s Service) UpdatePersonName(ctx context.Context, key, id string, input UpdatePersonNameJSONRequestBody) (int32, error) {
	if input.Revision < 1 || (input.Name == nil && input.Variants == nil) {
		return 0, invalidName
	}
	change := ApplyPersonNameParams{CardID: id}
	if input.Name != nil {
		if !validName(*input.Name) {
			return 0, invalidName
		}
		change.NewName = sql.NullString{Valid: true, String: *input.Name}
	}
	if input.Variants != nil {
		for _, v := range *input.Variants {
			if !validName(v) {
				return 0, invalidName
			}
		}
		change.ChangeVariants = true
		encoded, err := json.Marshal(*input.Variants)
		if err != nil {
			return 0, err
		}
		change.NewVariants = encoded
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	author, err := s.access.ForNameEdit(ctx, tx, key)
	if err != nil {
		return 0, err
	}
	q := New(tx)
	card, err := q.LockNameCard(ctx, LockNameCardParams{TreeID: author.TreeID, ID: id})
	if errors.Is(err, sql.ErrNoRows) {
		return 0, access.ErrTreeAccess
	}
	if err != nil {
		return 0, err
	}
	rows, err := q.FamilyLinks(ctx, author.TreeID)
	if err != nil {
		return 0, err
	}
	facts := access.CardFacts{PersonID: card.PersonID, BirthDate: card.BirthDate, Parents: map[string]bool{}}
	links := make([]kinship.Link, 0, len(rows))
	for _, row := range rows {
		if row.Certainty != "confirmed" || row.Role != "primary" {
			continue
		}
		links = append(links, kinship.Link{Parent: row.ParentID, Child: row.ChildID})
		if row.ChildID == card.PersonID {
			facts.Parents[row.ParentID] = true
		}
	}
	facts.OlderOnSide = kinship.OlderOnSide(author.PersonID, card.PersonID, links)
	permission := s.access.CheckNameEdit(ctx, tx, author, facts)
	if permission != nil && !errors.Is(permission, access.ErrApprovalRequired) {
		return 0, permission
	}
	if card.Revision != input.Revision {
		return 0, revisionConflict
	}
	if permission != nil {
		return 0, permission
	}
	change.AuthorID = author.PersonID
	revision, err := q.ApplyPersonName(ctx, change)
	if err != nil {
		return 0, err
	}
	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return revision, nil
}
