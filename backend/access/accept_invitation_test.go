package access

import (
	"database/sql"
	"testing"
	"time"
)

func TestInvitationAcceptanceAge(t *testing.T) {
	birth := time.Date(2013, 12, 30, 0, 0, 0, 0, time.UTC)
	card := sql.NullTime{Time: birth, Valid: true}
	if invitationAgeAllowed(card, birth.AddDate(14, 0, 0).Add(-time.Second)) {
		t.Fatal("under 14 accepted")
	}
	if !invitationAgeAllowed(card, birth.AddDate(14, 0, 0)) {
		t.Fatal("14th birthday denied")
	}
	if !invitationAgeAllowed(sql.NullTime{}, birth) {
		t.Fatal("unknown date denied")
	}
}
