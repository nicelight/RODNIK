package tree

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"rodnik/access"
	"rodnik/tree/kinship"
)

// ThumbnailSigner accepts only the server-owned bound thumbnail object key.
type ThumbnailSigner interface {
	SignThumbnail(context.Context, string, time.Duration) (string, error)
}

func (s Service) PreviewInvitation(ctx context.Context, key string, input PreviewInvitationJSONRequestBody) (InvitationPreview, error) {
	var result InvitationPreview
	if strings.TrimSpace(input.Token) == "" || len(input.Token) > 256 {
		return result, invalidName
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return result, err
	}
	defer tx.Rollback()
	target, err := s.access.PreviewInvitation(ctx, tx, key, input.Token)
	if err != nil {
		return result, err
	}
	q := New(tx)
	sender, err := q.InvitationPersonFacts(ctx, InvitationPersonFactsParams{TreeID: target.TreeID, PersonID: target.SenderPersonID})
	if errors.Is(err, sql.ErrNoRows) {
		return result, access.ErrTreeAccess
	}
	if err != nil {
		return result, err
	}
	recipient, err := q.InvitationPersonFacts(ctx, InvitationPersonFactsParams{TreeID: target.TreeID, PersonID: target.PersonID})
	if errors.Is(err, sql.ErrNoRows) {
		return result, access.ErrTreeAccess
	}
	if err != nil {
		return result, err
	}
	links, err := q.FamilyLinks(ctx, target.TreeID)
	if err != nil {
		return result, err
	}
	marriages, err := q.FamilyMarriages(ctx, target.TreeID)
	if err != nil {
		return result, err
	}
	relations := make([]kinship.LinkFact, 0, len(links))
	for _, l := range links {
		relations = append(relations, kinship.LinkFact{Parent: l.ParentID, Child: l.ChildID, Role: l.Role, Confirmed: l.Certainty == "confirmed"})
	}
	spouses := make([][2]string, 0, len(marriages))
	for _, m := range marriages {
		if m.Active {
			spouses = append(spouses, [2]string{m.FirstID, m.SecondID})
		}
	}
	a, b := kinship.InvitationRoles(target.SenderPersonID, target.PersonID, sender.Gender.String, recipient.Gender.String, relations, spouses)
	if sender.Name != "" {
		result.InviterName = &sender.Name
	}
	if a != "" && b != "" {
		result.InviterRole = &a
		result.RecipientRole = &b
	}
	if sender.PortraitManual && sender.ThumbnailKey.Valid {
		if s.thumbnailSigner == nil {
			return InvitationPreview{}, errors.New("thumbnail signer unavailable")
		}
		url, err := s.thumbnailSigner.SignThumbnail(ctx, sender.ThumbnailKey.String, 5*time.Minute)
		if err != nil || url == "" {
			return InvitationPreview{}, errors.New("thumbnail signing unavailable")
		}
		result.ThumbnailUrl = &url
	}
	if err = tx.Commit(); err != nil {
		return InvitationPreview{}, err
	}
	return result, nil
}
