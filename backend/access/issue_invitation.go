package access

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
)

type IssuedInvitation struct{ ID, Token string }

// IssueInvitation owns authorization and storage. The tree supplies current
// facts about the locked card, not credentials or permissions.
func (s *Service) IssueInvitation(ctx context.Context, tx *sql.Tx, key, treeID, cardID, personID string) (IssuedInvitation, error) {
	q := New(tx)
	account, err := q.LockFounder(ctx, LockFounderParams{SessionHash: digest(key), ExpiresAt: s.now()})
	member, err := participation(ctx, q, account, err)
	if err != nil {
		return IssuedInvitation{}, err
	}
	if member.TreeID == "" || member.TreeID != treeID {
		return IssuedInvitation{}, ErrTreeAccess
	}
	occupied, err := q.InvitationCardOccupied(ctx, InvitationCardOccupiedParams{TreeID: treeID, PersonID: personID})
	if err != nil {
		return IssuedInvitation{}, err
	}
	if occupied {
		return IssuedInvitation{}, invitationDenial{"occupied"}
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return IssuedInvitation{}, err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	id, err := q.InsertInvitation(ctx, InsertInvitationParams{TreeID: treeID, CardID: cardID, PersonID: personID, SenderID: account, TokenHash: digest(token)})
	if err != nil {
		return IssuedInvitation{}, err
	}
	return IssuedInvitation{ID: id, Token: token}, nil
}
