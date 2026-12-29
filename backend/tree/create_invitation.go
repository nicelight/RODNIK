package tree

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"rodnik/access"
)

func (s Service) CreateInvitation(ctx context.Context, key string, input CreateInvitationJSONRequestBody) (InvitationIssued, error) {
	if strings.TrimSpace(input.TreeId) == "" || strings.TrimSpace(input.CardId) == "" {
		return InvitationIssued{}, invalidName
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return InvitationIssued{}, err
	}
	defer tx.Rollback()
	// Establish session and permitted tree before looking up any card.
	member, err := s.access.ForAddRelative(ctx, tx, key)
	if err != nil {
		return InvitationIssued{}, err
	}
	if member.TreeID != input.TreeId {
		return InvitationIssued{}, access.ErrTreeAccess
	}
	person, err := New(tx).InvitationCard(ctx, InvitationCardParams{TreeID: input.TreeId, ID: input.CardId})
	if errors.Is(err, sql.ErrNoRows) {
		return InvitationIssued{}, access.ErrTreeAccess
	}
	if err != nil {
		return InvitationIssued{}, err
	}
	issued, err := s.access.IssueInvitation(ctx, tx, key, input.TreeId, input.CardId, person)
	if err != nil {
		return InvitationIssued{}, err
	}
	if err = tx.Commit(); err != nil {
		return InvitationIssued{}, err
	}
	return InvitationIssued{Id: issued.ID, Token: issued.Token}, nil
}
