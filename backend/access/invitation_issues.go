package access

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"errors"
	"time"
)

type invitationDenial struct{ reason string }

func (e invitationDenial) Error() string { return "invitation denied" }
func (e invitationDenial) Unwrap() error { return ErrTreeAccess }
func invitationStateReason(purpose, state string) error {
	if purpose != "tree" {
		return invitationDenial{"wrong_purpose"}
	}
	switch state {
	case "active":
		return nil
	case "revoked":
		return invitationDenial{"revoked"}
	case "used":
		return invitationDenial{"used"}
	default:
		return invitationDenial{"forbidden"}
	}
}

var ErrInvitationInvalidRequest = errors.New("invalid invitation request")

func invitationReason(err error) string {
	var reason invitationDenial
	switch {
	case errors.As(err, &reason):
		return reason.reason
	case errors.Is(err, ErrInvitationInvalidRequest):
		return "invalid_request"
	case errors.Is(err, ErrSession), errors.Is(err, denied), errors.Is(err, sql.ErrNoRows):
		return "no_session"
	case errors.Is(err, ErrAlreadyMember):
		return "already_member"
	case errors.Is(err, ageUnconfirmed):
		return "age_restricted"
	case errors.Is(err, ErrTreeAccess):
		return "forbidden"
	default:
		return "technical"
	}
}
func InvitationErrorStatus(err error) int {
	switch invitationReason(err) {
	case "invalid_request":
		return 400
	case "age_restricted":
		if errors.Is(err, ageUnconfirmed) {
			return 400
		}
		return 403
	case "no_session":
		return 401
	case "already_member":
		return 409
	case "technical":
		return 503
	default:
		return 403
	}
}
func serverStep(step string) bool {
	switch step {
	case "issue", "login", "preview", "revoke", "accept":
		return true
	}
	return false
}
func validClientIssue(step, reason string) bool {
	switch reason {
	case "client_network":
		return serverStep(step)
	case "closed":
		return step == "close"
	case "cancelled":
		return step == "login"
	}
	return false
}

// RecordInvitationFailure is called only after the failed business transaction
// has returned/rolled back. The caller passes a bounded operation and error,
// never the supplied token, target, account ID or request payload.
func (s *Service) RecordInvitationFailure(ctx context.Context, key, step string, failure error) (string, error) {
	if !serverStep(step) || failure == nil {
		return "", errors.New("invalid invitation event")
	}
	return s.recordInvitationIssue(ctx, key, step, invitationReason(failure), "server", true)
}
func (s *Service) recordInvitationIssue(ctx context.Context, key, step, reason, source string, feedback bool) (string, error) {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
	defer cancel()
	q := New(s.db)
	var actor sql.NullInt64
	if key != "" {
		id, err := q.CurrentAccount(ctx, CurrentAccountParams{SessionHash: digest(key), ExpiresAt: s.now()})
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return "", err
		}
		actor = sql.NullInt64{Int64: id, Valid: err == nil}
	}
	var token string
	var hash []byte
	if feedback {
		random := make([]byte, 32)
		if _, err := rand.Read(random); err != nil {
			return "", err
		}
		token = base64.RawURLEncoding.EncodeToString(random)
		hash = digest(token)
	}
	err := q.InsertInvitationIssue(ctx, InsertInvitationIssueParams{OccurredAt: s.now(), Step: step, Reason: reason, Source: source, AccountID: actor, FeedbackKeyHash: hash})
	if err != nil {
		return "", err
	}
	return token, nil
}
