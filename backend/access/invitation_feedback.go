package access

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"unicode"
	"unicode/utf8"
)

var feedbackInvalid = errors.New("invalid feedback")
var feedbackDenied = errors.New("feedback key denied")
var feedbackConflict = errors.New("feedback already submitted")

// Preserve exact text, including formatting and international phone prefixes.
// Validation prevents empty, control-containing or excessively large input;
// no normalization, phone ownership assertion or contact lookup is made.
func validInvitationFeedback(input SubmitInvitationFeedbackJSONRequestBody) bool {
	if !utf8.ValidString(input.FeedbackKey) || strings.TrimSpace(input.FeedbackKey) == "" || len(input.FeedbackKey) > 256 {
		return false
	}
	if !utf8.ValidString(input.Phone) || strings.TrimSpace(input.Phone) == "" || utf8.RuneCountInString(input.Phone) > 64 {
		return false
	}
	hasDigit := false
	for _, r := range input.Phone {
		if unicode.IsDigit(r) {
			hasDigit = true
			continue
		}
		if !strings.ContainsRune("+-().  ", r) {
			return false
		}
	}
	if !hasDigit {
		return false
	}
	if !utf8.ValidString(input.Message) || strings.TrimSpace(input.Message) == "" || utf8.RuneCountInString(input.Message) > 4000 {
		return false
	}
	for _, r := range input.Message {
		if unicode.IsControl(r) && r != 10 && r != 13 && r != 9 {
			return false
		}
	}
	return true
}
func (s *Service) submitInvitationFeedback(ctx context.Context, input SubmitInvitationFeedbackJSONRequestBody) error {
	if !validInvitationFeedback(input) {
		return feedbackInvalid
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	q := New(tx)
	hash := digest(input.FeedbackKey)
	row, err := q.LockInvitationFeedback(ctx, hash)
	if errors.Is(err, sql.ErrNoRows) {
		return feedbackDenied
	}
	if err != nil {
		return err
	}
	if row.FeedbackPhone.Valid || row.FeedbackMessage.Valid {
		if row.FeedbackPhone.Valid && row.FeedbackMessage.Valid && row.FeedbackPhone.String == input.Phone && row.FeedbackMessage.String == input.Message {
			return tx.Commit()
		}
		return feedbackConflict
	}
	rows, err := q.StoreInvitationFeedback(ctx, StoreInvitationFeedbackParams{FeedbackKeyHash: hash, FeedbackPhone: sql.NullString{String: input.Phone, Valid: true}, FeedbackMessage: sql.NullString{String: input.Message, Valid: true}})
	if err != nil {
		return err
	}
	if rows != 1 {
		return errors.New("feedback not stored")
	}
	return tx.Commit()
}
