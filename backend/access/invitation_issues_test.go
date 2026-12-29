package access

import (
	"errors"
	"testing"
)

func TestInvitationIssueReasons(t *testing.T) {
	for _, v := range []struct {
		err    error
		reason string
		status int
	}{
		{ErrInvitationInvalidRequest, "invalid_request", 400}, {ErrSession, "no_session", 401}, {ErrTreeAccess, "forbidden", 403},
		{invitationDenial{"unknown_token"}, "unknown_token", 403}, {invitationDenial{"wrong_purpose"}, "wrong_purpose", 403},
		{invitationDenial{"revoked"}, "revoked", 403}, {invitationDenial{"used"}, "used", 403},
		{invitationDenial{"occupied"}, "occupied", 403}, {ErrAlreadyMember, "already_member", 409},
		{invitationDenial{"age_restricted"}, "age_restricted", 403}, {ageUnconfirmed, "age_restricted", 400},
		{errors.New("private exception"), "technical", 503},
	} {
		if invitationReason(v.err) != v.reason || InvitationErrorStatus(v.err) != v.status {
			t.Fatal("wrong reason or status")
		}
	}
	if !validClientIssue("preview", "client_network") || !validClientIssue("close", "closed") || !validClientIssue("login", "cancelled") || validClientIssue("preview", "revoked") || validClientIssue("close", "age_restricted") {
		t.Fatal("client reason allowlist")
	}
}
