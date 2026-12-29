package access

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// Lock the receiving account before the invitation. The same account lock
// protects Start/JoinNewTree; the same invitation row protects revoke.
func (s *Service) lockInvitationAcceptance(ctx context.Context, tx *sql.Tx, key, token string) (int64, LockInvitationForAcceptanceRow, error) {
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: digest(key), ExpiresAt: s.now()})
	member, err := participation(ctx, q, account, err)
	if err != nil {
		return 0, LockInvitationForAcceptanceRow{}, err
	}
	if member.TreeID != "" {
		return 0, LockInvitationForAcceptanceRow{}, ErrAlreadyMember
	}
	target, err := q.LockInvitationForAcceptance(ctx, digest(token))
	if errors.Is(err, sql.ErrNoRows) {
		err = invitationDenial{"unknown_token"}
	}
	if err == nil {
		err = invitationStateReason(target.Purpose, target.State)
	}
	if err == nil {
		_, err = q.LockInvitationSender(ctx, LockInvitationSenderParams{AccountID: target.SenderID, TreeID: target.TreeID})
		if errors.Is(err, sql.ErrNoRows) {
			err = ErrTreeAccess
		}
	}
	return account, target, err
}

// Tree reads and locks the current card using only these server-owned facts.
func (s *Service) PrepareInvitationAcceptance(ctx context.Context, tx *sql.Tx, key, token string) (LockInvitationForAcceptanceRow, error) {
	_, target, err := s.lockInvitationAcceptance(ctx, tx, key, token)
	return target, err
}

func invitationAgeAllowed(birthDate sql.NullTime, now time.Time) bool {
	return !birthDate.Valid || !now.Before(birthDate.Time.AddDate(14, 0, 0))
}

// The Tree owns and holds the card lock. A competing token for the same
// person cannot pass the occupancy check until the first transaction ends.
// All access writes are part of the transaction owned by Tree.
func (s *Service) AcceptInvitation(ctx context.Context, tx *sql.Tx, key, token, treeID, cardID, personID string, birthDate sql.NullTime) error {
	account, target, err := s.lockInvitationAcceptance(ctx, tx, key, token)
	if err != nil {
		return err
	}
	if target.TreeID != treeID || target.CardID != cardID || target.PersonID != personID {
		return ErrTreeAccess
	}
	if !invitationAgeAllowed(birthDate, s.now()) {
		return invitationDenial{"age_restricted"}
	}
	q := New(tx)
	occupied, err := q.InvitationCardOccupied(ctx, InvitationCardOccupiedParams{TreeID: treeID, PersonID: personID})
	if err != nil {
		return err
	}
	if occupied {
		return invitationDenial{"occupied"}
	}
	if err = q.AddMembership(ctx, AddMembershipParams{AccountID: account, TreeID: treeID}); err != nil {
		return err
	}
	if err = q.BindPerson(ctx, BindPersonParams{AccountID: account, TreeID: treeID, PersonID: personID}); err != nil {
		return err
	}
	_, err = q.ConsumeInvitation(ctx, target.ID)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrTreeAccess
	}
	return err
}
