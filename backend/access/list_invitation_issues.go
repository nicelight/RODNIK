package access

import (
	"context"
	"math"
	"strconv"
)

func (s *Service) listInvitationIssues(ctx context.Context, key string, filters SelectInvitationIssuePageParams, page int64) (InvitationIssuePage, error) {
	if err := s.requireAdmin(ctx, key, s.now()); err != nil {
		return InvitationIssuePage{}, err
	}
	const size = 50
	filters.SkipRows = min(page-1, math.MaxInt64/size) * size
	rows, err := New(s.db).SelectInvitationIssuePage(ctx, filters)
	if err != nil {
		return InvitationIssuePage{}, err
	}
	result := InvitationIssuePage{Page: page, Issues: make([]InvitationIssue, 0, len(rows))}
	for _, row := range rows {
		result.Total = row.Total
		if row.IssueID == "" {
			continue
		}
		item := InvitationIssue{Id: row.IssueID, OccurredAt: row.OccurredAt.Time.UTC(), Step: row.Step.String, Reason: row.Reason.String}
		if row.AccountID.Valid {
			id := strconv.FormatInt(row.AccountID.Int64, 10)
			item.AccountId = &id
		}
		if row.TelegramUsername.Valid {
			name := row.TelegramUsername.String
			item.TelegramUsername = &name
		}
		if row.FeedbackPhone.Valid {
			phone := row.FeedbackPhone.String
			item.Phone = &phone
		}
		if row.FeedbackMessage.Valid {
			message := row.FeedbackMessage.String
			item.Message = &message
		}
		result.Issues = append(result.Issues, item)
	}
	return result, nil
}
