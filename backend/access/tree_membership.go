package access

import (
	"context"
	"database/sql"
	"errors"
)

var ErrSession = errors.New("invalid site session")
var ErrTreeAccess = errors.New("tree access denied")

type Participation struct {
	TreeID, PersonID string
}

// All site accounts currently come from independent registration.
// Serialize starts on the account, including starts from different devices.
func (s *Service) ForTreeStart(ctx context.Context, tx *sql.Tx, key string) (Participation, error) {
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: digest(key), ExpiresAt: s.now()})
	return participation(ctx, q, account, err)
}

func (s *Service) JoinNewTree(ctx context.Context, tx *sql.Tx, key, treeID, personID string) error {
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: digest(key), ExpiresAt: s.now()})
	current, err := participation(ctx, q, account, err)
	if err != nil {
		return err
	}
	if current.TreeID != "" {
		return ErrTreeAccess
	}
	if err := q.AddMembership(ctx, AddMembershipParams{AccountID: account, TreeID: treeID}); err != nil {
		return err
	}
	return q.BindPerson(ctx, BindPersonParams{AccountID: account, TreeID: treeID, PersonID: personID})
}

func (s *Service) ForTreeRead(ctx context.Context, tx *sql.Tx, key, requested string) (Participation, error) {
	q := New(tx)
	account, err := q.CurrentAccount(ctx, CurrentAccountParams{SessionHash: digest(key), ExpiresAt: s.now()})
	current, err := participation(ctx, q, account, err)
	if err != nil {
		return Participation{}, err
	}
	if requested != "" && current.TreeID != requested {
		return Participation{}, ErrTreeAccess
	}
	return current, nil
}

func participation(ctx context.Context, q *Queries, account int64, err error) (Participation, error) {
	if errors.Is(err, sql.ErrNoRows) {
		return Participation{}, ErrSession
	}
	if err != nil {
		return Participation{}, err
	}
	row, err := q.Membership(ctx, account)
	if errors.Is(err, sql.ErrNoRows) {
		return Participation{}, nil
	}
	if err != nil {
		return Participation{}, err
	}
	if !row.PersonID.Valid {
		return Participation{}, ErrTreeAccess
	}
	return Participation{TreeID: row.TreeID, PersonID: row.PersonID.String}, nil
}

// ForAddRelative authorizes adding a card or parent link in the member's tree.
func (s *Service) ForAddRelative(ctx context.Context, tx *sql.Tx, key string) (Participation, error) {
	current, err := s.ForTreeStart(ctx, tx, key)
	if err == nil && current.TreeID == "" {
		return Participation{}, ErrTreeAccess
	}
	return current, err
}
