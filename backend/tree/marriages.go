package tree

import (
	"context"
	"database/sql"
	"errors"

	"rodnik/access"
)

// marriageWrite checks the member's own tree, then serializes marriage writes
// within that tree. Different families need not wait on one another.
func (s Service) marriageWrite(ctx context.Context, tx *sql.Tx, key, treeID string) (*Queries, error) {
	member, err := s.access.ForAddRelative(ctx, tx, key)
	if err != nil {
		return nil, err
	}
	if member.TreeID != treeID {
		return nil, access.ErrTreeAccess
	}
	q := New(tx)
	if _, err = q.LockMarriageTree(ctx, treeID); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, access.ErrTreeAccess
		}
		return nil, err
	}
	return q, nil
}

func (s Service) CreateMarriage(ctx context.Context, key string, body CreateMarriageJSONRequestBody) (Marriage, error) {
	if !validName(body.TreeId) || !validName(body.FirstId) || !validName(body.SecondId) || body.FirstId == body.SecondId {
		return Marriage{}, invalidLink
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Marriage{}, err
	}
	defer tx.Rollback()
	q, err := s.marriageWrite(ctx, tx, key, body.TreeId)
	if err != nil {
		return Marriage{}, err
	}
	for _, personID := range []string{body.FirstId, body.SecondId} {
		if _, err = q.OwnerCard(ctx, OwnerCardParams{TreeID: body.TreeId, PersonID: personID}); err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return Marriage{}, access.ErrTreeAccess
			}
			return Marriage{}, err
		}
	}
	found, err := q.ActiveMarriage(ctx, ActiveMarriageParams{TreeID: body.TreeId, FirstID: body.FirstId, SecondID: body.SecondId})
	var marriage Marriage
	switch {
	case err == nil:
		marriage = Marriage{Id: found.ID, FirstId: found.FirstID, SecondId: found.SecondID, Active: found.Active}
	case errors.Is(err, sql.ErrNoRows):
		// No active row for this unordered pair: the new union has its own ID.
		created, err := q.InsertMarriage(ctx, InsertMarriageParams{TreeID: body.TreeId, FirstID: body.FirstId, SecondID: body.SecondId})
		if err != nil {
			return Marriage{}, err
		}
		marriage = Marriage{Id: created.ID, FirstId: created.FirstID, SecondId: created.SecondID, Active: created.Active}
	default:
		return Marriage{}, err
	}
	if err = tx.Commit(); err != nil {
		return Marriage{}, err
	}
	return marriage, nil
}

func (s Service) DivorceMarriage(ctx context.Context, key, id string, body DivorceMarriageJSONRequestBody) (Marriage, error) {
	if !validName(id) || !validName(body.TreeId) || bool(body.Active) {
		return Marriage{}, invalidLink
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Marriage{}, err
	}
	defer tx.Rollback()
	q, err := s.marriageWrite(ctx, tx, key, body.TreeId)
	if err != nil {
		return Marriage{}, err
	}
	record, err := q.ReadMarriage(ctx, ReadMarriageParams{TreeID: body.TreeId, ID: id})
	if errors.Is(err, sql.ErrNoRows) {
		return Marriage{}, access.ErrTreeAccess
	}
	if err != nil {
		return Marriage{}, err
	}
	// The row's composite FKs already require both cards in this tree.
	// Never modify the people, edges, memberships, or other union records.
	if record.Active {
		if _, err = q.MarkMarriageInactive(ctx, MarkMarriageInactiveParams{TreeID: body.TreeId, ID: id}); err != nil {
			return Marriage{}, err
		}
	}
	if err = tx.Commit(); err != nil {
		return Marriage{}, err
	}
	return Marriage{Id: record.ID, FirstId: record.FirstID, SecondId: record.SecondID, Active: false}, nil
}
