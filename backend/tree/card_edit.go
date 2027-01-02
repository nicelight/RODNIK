package tree

import (
	"context"
	"database/sql"

	"rodnik/access"
	"rodnik/tree/kinship"
)

// checkCardEdit evaluates the same published facts for every direct card
// edit. Caller holds the card lock and checks the revision before returning
// approval_required, preserving the established conflict precedence.
func checkCardEdit(ctx context.Context, q *Queries, accounts *access.Service, tx *sql.Tx, author access.Participation, card LockNameCardRow) error {
	rows, err := q.FamilyLinks(ctx, author.TreeID)
	if err != nil {
		return err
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
	return accounts.CheckNameEdit(ctx, tx, author, facts)
}
