package access

import (
	"context"
	"time"
)

const onlineWindow = 6 * time.Minute

func (s *Service) accountCounts(ctx context.Context, key string) (CountAccountsRow, error) {
	now := s.now()
	if err := s.requireAdmin(ctx, key, now); err != nil {
		return CountAccountsRow{}, err
	}
	return New(s.db).CountAccounts(ctx, now.Add(-onlineWindow))
}
