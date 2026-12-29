package access

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"errors"
	"time"
)

var notAdmin = errors.New("ordinary account")

func (s *Service) signInAdmin(ctx context.Context, login, password string) (*session, error) {
	validLogin := subtle.ConstantTimeCompare(digest(login), digest(s.adminLogin))
	validPassword := subtle.ConstantTimeCompare(digest(password), digest(s.adminPassword))
	if s.adminLogin == "" || s.adminPassword == "" || validLogin&validPassword != 1 {
		return nil, denied
	}
	now := s.now().UTC()
	result := &session{key: rand.Text(), device: rand.Text()}
	err := New(s.db).IssueAdminSession(ctx, IssueAdminSessionParams{
		SessionHash: digest(result.key), DeviceHash: digest(result.device),
		SignedInAt: now, ExpiresAt: expires(now),
	})
	return result, err
}

func (s *Service) requireAdmin(ctx context.Context, key string, now time.Time) error {
	if key == "" {
		return denied
	}
	active, err := New(s.db).IsAdmin(ctx, IsAdminParams{SessionHash: digest(key), ExpiresAt: now})
	if err != nil {
		return err
	}
	if active && s.adminLogin != "" && s.adminPassword != "" {
		return nil
	}
	_, err = New(s.db).CurrentAccount(ctx, CurrentAccountParams{SessionHash: digest(key), ExpiresAt: now})
	if err == nil {
		return notAdmin
	}
	if errors.Is(err, sql.ErrNoRows) {
		return denied
	}
	return err
}
