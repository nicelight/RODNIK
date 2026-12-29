package tree

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"rodnik/access"
)

var invalidLink = errors.New("invalid parent link")

func (s Service) LinkRelatives(ctx context.Context, key string, input LinkRelativesJSONRequestBody) (ParentLink, error) {
	if input.ParentId == input.ChildId || strings.TrimSpace(input.TreeId) == "" || strings.TrimSpace(input.ParentId) == "" || strings.TrimSpace(input.ChildId) == "" {
		return ParentLink{}, invalidLink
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
	err = q.EnsureParentLink(ctx, EnsureParentLinkParams{TreeID: owner.TreeID, ParentID: input.ParentId, ChildID: input.ChildId})
	if err != nil {
		return ParentLink{}, err
	}
	if err = tx.Commit(); err != nil {
		return ParentLink{}, err
	}
	return ParentLink{ParentId: input.ParentId, ChildId: input.ChildId}, nil
}
