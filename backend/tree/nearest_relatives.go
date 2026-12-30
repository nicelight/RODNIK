package tree

import (
	"context"
	"database/sql"
	"errors"

	"rodnik/access"
	"rodnik/tree/kinship"
)

// ReadRelatives reads only the requested anchor in the member's allowed tree.
// The facts and the nearest roles belong to the same database snapshot.
func (s Service) ReadRelatives(ctx context.Context, key, treeID, personID string) ([]RelativeRole, error) {
	if !validName(treeID) || !validName(personID) {
		return nil, invalidLink
	}
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	member, err := s.access.ForTreeRead(ctx, tx, key, treeID)
	if err != nil {
		return nil, err
	}
	q := New(tx)
	if _, err = q.OwnerCard(ctx, OwnerCardParams{TreeID: member.TreeID, PersonID: personID}); errors.Is(err, sql.ErrNoRows) {
		return nil, access.ErrTreeAccess
	} else if err != nil {
		return nil, err
	}
	rows, err := q.NearestLinkFacts(ctx, NearestLinkFactsParams{TreeID: member.TreeID, PersonID: personID})
	if err != nil {
		return nil, err
	}
	genders := make(map[string]string)
	links := make([]kinship.LinkFact, len(rows))
	for i, row := range rows {
		genders[row.ParentID] = row.ParentGender.String
		genders[row.ChildID] = row.ChildGender.String
		links[i] = kinship.LinkFact{Parent: row.ParentID, Child: row.ChildID, Role: row.Role, Confirmed: row.Certainty == "confirmed"}
	}
	near := kinship.Nearest(personID, genders, links)
	result := make([]RelativeRole, len(near))
	for i, rel := range near {
		certainty := LinkCertainty("unconfirmed")
		if rel.Confirmed {
			certainty = "confirmed"
		}
		result[i] = RelativeRole{PersonId: rel.Person, Role: RelativeRoleRole(rel.Role), Certainty: certainty}
	}
	return result, nil
}
