package access

import (
	"context"
	"database/sql"
	"errors"
)

var ErrAlreadyMember = errors.New("already member")

// PreviewInvitation resolves only the permitted context. It does not consume
// the invitation or grant any right to the rest of the family.
func (s *Service) PreviewInvitation(ctx context.Context, tx *sql.Tx, key, token string) (PreviewInvitationTargetRow, error) {
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: digest(key), ExpiresAt: s.now()})
	member, err := participation(ctx, q, account, err)
	if err != nil {
		return PreviewInvitationTargetRow{}, err
	}
	if member.TreeID != "" {
		return PreviewInvitationTargetRow{}, ErrAlreadyMember
	}
	result, err := q.PreviewInvitationTarget(ctx, digest(token))
	if errors.Is(err, sql.ErrNoRows) {
		err = ErrTreeAccess
	}
	return result, err
}
