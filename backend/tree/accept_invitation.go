package tree

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"rodnik/access"
)

func (s Service) AcceptInvitation(ctx context.Context, key string, input AcceptInvitationJSONRequestBody) (InvitationAccepted, error) {
	var result InvitationAccepted
	if strings.TrimSpace(input.Token) == "" || len(input.Token) > 256 {
		return result, invalidName
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return result, err
	}
	defer tx.Rollback()
	target, err := s.access.PrepareInvitationAcceptance(ctx, tx, key, input.Token)
	if err != nil {
		return result, err
	}
	card, err := New(tx).LockInvitationCardFacts(ctx, LockInvitationCardFactsParams{TreeID: target.TreeID, ID: target.CardID})
	if errors.Is(err, sql.ErrNoRows) {
		return result, access.ErrTreeAccess
	}
	if err != nil {
		return result, err
	}
	if err = s.access.AcceptInvitation(ctx, tx, key, input.Token, target.TreeID, target.CardID, card.PersonID, card.BirthDate); err != nil {
		return result, err
	}
	if err = tx.Commit(); err != nil {
		return result, err
	}
	return InvitationAccepted{TreeId: target.TreeID, CardId: target.CardID}, nil
}
