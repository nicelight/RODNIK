package access

import (
	"context"
	"database/sql"
	"errors"
)

var ErrAlreadyMember = errors.New("already member")

type PreviewContext struct{ TreeID, CardID, PersonID, SenderPersonID string }

func (s *Service) PreviewInvitation(ctx context.Context, tx *sql.Tx, key, token string) (PreviewContext, error) {
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: digest(key), ExpiresAt: s.now()})
	member, err := participation(ctx, q, account, err)
	if err != nil {
		return PreviewContext{}, err
	}
	if member.TreeID != "" {
		return PreviewContext{}, ErrAlreadyMember
	}
	result, err := q.PreviewInvitationTarget(ctx, digest(token))
	if errors.Is(err, sql.ErrNoRows) {
		err = invitationDenial{"unknown_token"}
	}
	if err != nil {
		return PreviewContext{}, err
	}
	if err = invitationStateReason(result.Purpose, result.State); err != nil {
		return PreviewContext{}, err
	}
	sender, err := q.LockInvitationSender(ctx, LockInvitationSenderParams{AccountID: result.SenderID, TreeID: result.TreeID})
	if errors.Is(err, sql.ErrNoRows) {
		err = ErrTreeAccess
	}
	if err != nil {
		return PreviewContext{}, err
	}
	occupied, err := q.InvitationCardOccupied(ctx, InvitationCardOccupiedParams{TreeID: result.TreeID, PersonID: result.PersonID})
	if err != nil {
		return PreviewContext{}, err
	}
	if occupied {
		return PreviewContext{}, invitationDenial{"occupied"}
	}
	return PreviewContext{TreeID: result.TreeID, CardID: result.CardID, PersonID: result.PersonID, SenderPersonID: sender}, nil
}
