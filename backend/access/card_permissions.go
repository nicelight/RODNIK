package access

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

var ErrApprovalRequired = errors.New("approval required")

type CardFacts struct {
	PersonID             string
	BirthDate            []byte
	Parents, OlderOnSide map[string]bool
}

func (s *Service) ForNameEdit(ctx context.Context, tx *sql.Tx, key string) (Participation, error) {
	member, err := s.ForTreeStart(ctx, tx, key)
	if err == nil && member.TreeID == "" {
		return Participation{}, ErrTreeAccess
	}
	return member, err
}

func (s *Service) CheckNameEdit(ctx context.Context, tx *sql.Tx, author Participation, card CardFacts) error {
	if card.PersonID == author.PersonID {
		return nil
	}
	now := s.now()
	owners, err := New(tx).CardOwners(ctx, CardOwnersParams{TreeID: author.TreeID, SinceAt: now.Add(-60 * 24 * time.Hour)})
	if err != nil {
		return err
	}
	var registeredParent, needsApproval bool
	for _, owner := range owners {
		if owner.PersonID == card.PersonID {
			return ErrTreeAccess
		}
		if card.Parents[owner.PersonID] {
			registeredParent = true
		}
		if card.OlderOnSide[owner.PersonID] && owner.Active.Bool {
			needsApproval = true
		}
	}
	minor, err := knownChild(card.BirthDate, now)
	if err != nil {
		return err
	}
	if minor && registeredParent {
		if card.Parents[author.PersonID] {
			return nil
		}
		return ErrTreeAccess
	}
	if needsApproval {
		return ErrApprovalRequired
	}
	return nil
}
