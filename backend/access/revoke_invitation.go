package access

import (
	"context"
	"database/sql"
	"errors"
)

func (s *Service) listInvitations(ctx context.Context, key, treeID, cardID string) ([]string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: digest(key), ExpiresAt: s.now()})
	current, err := participation(ctx, q, account, err)
	if err != nil {
		return nil, err
	}
	if current.TreeID == "" || current.TreeID != treeID {
		return nil, ErrTreeAccess
	}
	ids, err := q.ListOwnInvitations(ctx, ListOwnInvitationsParams{SenderID: account, TreeID: treeID, CardID: cardID})
	if err != nil {
		return nil, err
	}
	if ids == nil {
		ids = []string{}
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return ids, nil
}

// UPDATE checks the same active row that acceptance will consume. Only one
// terminal transition can succeed, and neither replay nor revoke changes rights.
func (s *Service) revokeInvitation(ctx context.Context, key, id string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: digest(key), ExpiresAt: s.now()})
	current, err := participation(ctx, q, account, err)
	if err != nil {
		return err
	}
	if current.TreeID == "" {
		return ErrTreeAccess
	}
	target, err := q.LockInvitationForRevoke(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return invitationDenial{"unknown_token"}
	}
	if err != nil {
		return err
	}
	if target.SenderID != account || target.TreeID != current.TreeID {
		return ErrTreeAccess
	}
	if err = invitationStateReason(target.Purpose, target.State); err != nil {
		return err
	}
	_, err = q.RevokeOwnInvitation(ctx, RevokeOwnInvitationParams{ID: id, SenderID: account, TreeID: current.TreeID})
	if errors.Is(err, sql.ErrNoRows) {
		return ErrTreeAccess
	}
	if err != nil {
		return err
	}
	return tx.Commit()
}
