package tree

import (
	"context"
	"database/sql"
	"errors"

	"rodnik/access"
)

var additionalParentLimit = errors.New("additional biological parent limit")

// Validate wire facts before writing; omitted values preserve the old request contract.
func parentFacts(certainty *LinkCertainty, role *ParentRole) (LinkCertainty, ParentRole, error) {
	c, r := LinkCertainty("confirmed"), ParentRole("primary")
	if certainty != nil {
		c = *certainty
	}
	if role != nil {
		r = *role
	}
	if (c != "confirmed" && c != "unconfirmed") || (r != "primary" && r != "additionalBiological") {
		return "", "", invalidLink
	}
	return c, r, nil
}

// Before inserting a new additional edge, serialize cap checks for this child.
// Existing pairs are exempt from the cap so exact retries remain idempotent.
// NO KEY UPDATE is compatible with the foreign key's key-share lock.
func ensureAdditionalParentCapacity(ctx context.Context, q *Queries, treeID, parentID, childID string) error {
	if _, err := q.LockRelationshipChild(ctx, LockRelationshipChildParams{TreeID: treeID, PersonID: childID}); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return access.ErrTreeAccess
		}
		return err
	}
	_, err := q.ReadParentLink(ctx, ReadParentLinkParams{TreeID: treeID, ParentID: parentID, ChildID: childID})
	if err == nil {
		return nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	count, err := q.CountAdditionalParents(ctx, CountAdditionalParentsParams{TreeID: treeID, ChildID: childID})
	if err != nil {
		return err
	}
	if count >= 2 {
		return additionalParentLimit
	}
	return nil
}
