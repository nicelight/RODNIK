package tree

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"rodnik/access"
)

var invalidLink = errors.New("invalid parent link")
var linkFactsConflict = errors.New("existing parent link facts conflict")

func (s Service) LinkRelatives(ctx context.Context, key string, input LinkRelativesJSONRequestBody) (ParentLink, error) {
	if input.ParentId == input.ChildId || strings.TrimSpace(input.TreeId) == "" || strings.TrimSpace(input.ParentId) == "" || strings.TrimSpace(input.ChildId) == "" {
		return ParentLink{}, invalidLink
	}
	certainty, role, err := parentFacts(input.Certainty, input.Role)
	if err != nil {
		return ParentLink{}, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return ParentLink{}, err
	}
	defer tx.Rollback()
	owner, err := s.access.ForAddRelative(ctx, tx, key)
	if err != nil {
		return ParentLink{}, err
	}
	if owner.TreeID != input.TreeId {
		return ParentLink{}, access.ErrTreeAccess
	}
	q := New(tx)
	for _, id := range []string{input.ParentId, input.ChildId} {
		_, err = q.OwnerCard(ctx, OwnerCardParams{TreeID: owner.TreeID, PersonID: id})
		if errors.Is(err, sql.ErrNoRows) {
			return ParentLink{}, access.ErrTreeAccess
		}
		if err != nil {
			return ParentLink{}, err
		}
	}
	if role == "additionalBiological" {
		if err = ensureAdditionalParentCapacity(ctx, q, owner.TreeID, input.ParentId, input.ChildId); err != nil {
			return ParentLink{}, err
		}
	}
	err = q.EnsureParentLink(ctx, EnsureParentLinkParams{TreeID: owner.TreeID, ParentID: input.ParentId, ChildID: input.ChildId, Certainty: string(certainty), Role: string(role)})
	if err != nil {
		return ParentLink{}, err
	}
	// A repeat without explicit new facts returns the persisted link. Explicit
	// different facts are not an edit operation and must not appear successful.
	saved, err := q.ReadParentLink(ctx, ReadParentLinkParams{TreeID: owner.TreeID, ParentID: input.ParentId, ChildID: input.ChildId})
	if err != nil {
		return ParentLink{}, err
	}
	if (input.Certainty != nil && string(*input.Certainty) != saved.Certainty) ||
		(input.Role != nil && string(*input.Role) != saved.Role) {
		return ParentLink{}, linkFactsConflict
	}
	if err = tx.Commit(); err != nil {
		return ParentLink{}, err
	}
	return ParentLink{ParentId: saved.ParentID, ChildId: saved.ChildID, Certainty: LinkCertainty(saved.Certainty), Role: ParentRole(saved.Role)}, nil
}
