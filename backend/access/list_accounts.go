package access

import (
	"context"
	"math"
)

func (s *Service) listAccounts(ctx context.Context, key string, online bool, page int64) (AccountPage, error) {
	now := s.now()
	if err := s.requireAdmin(ctx, key, now); err != nil {
		return AccountPage{}, err
	}
	// Even a page beyond bigint offsets must stay empty, without wrapping to page one.
	const size = 50
	offset := min(page-1, math.MaxInt64/size) * size
	rows, err := New(s.db).SelectAccountPage(ctx, SelectAccountPageParams{
		Online: online, Cutoff: now.Add(-onlineWindow), SkipRows: offset,
	})
	if err != nil {
		return AccountPage{}, err
	}
	result := AccountPage{Page: page, Accounts: make([]AccountActivity, 0, len(rows))}
	for _, row := range rows {
		result.Total = row.Total
		// LEFT JOIN preserves the total on empty pages.
		if row.AccountID == "" {
			continue
		}
		item := AccountActivity{Id: row.AccountID}
		if row.LastHeartbeatAt.Valid {
			at := row.LastHeartbeatAt.Time.UTC()
			item.LastHeartbeatAt = &at
		}
		result.Accounts = append(result.Accounts, item)
	}
	return result, nil
}
