package access

import (
	"context"
	"database/sql"
)

// ForProfilePhotoGrant locks the current site account/session and returns an
// opaque reference to the original authorization for asynchronous completion.
// The upload owner is still checked against the target card by Tree.
func (s *Service) ForProfilePhotoGrant(ctx context.Context, tx *sql.Tx, key string) (Participation, []byte, error) {
	hash := digest(key)
	member, err := s.CheckProfilePhotoGrant(ctx, tx, hash)
	if err != nil {
		return Participation{}, nil, err
	}
	return member, hash, nil
}

// CheckProfilePhotoGrant revalidates the original site session without storing
// a usable browser credential in Tree. Access remains owner of accounts.
func (s *Service) CheckProfilePhotoGrant(ctx context.Context, tx *sql.Tx, hash []byte) (Participation, error) {
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: hash, ExpiresAt: s.now()})
	member, err := participation(ctx, q, account, err)
	if err == nil && member.TreeID == "" {
		return Participation{}, ErrTreeAccess
	}
	return member, err
}
