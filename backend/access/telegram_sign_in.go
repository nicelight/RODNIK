// Package access owns account registration and website sessions.
package access

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
)

const issuer = "https://oauth.telegram.org"
const attemptTTL = 10 * time.Minute

var denied = errors.New("access denied")
var ageUnconfirmed = errors.New("age not confirmed")
var unavailable = errors.New("Telegram Login not configured")

type Service struct {
	stageLogins               []string
	stagePassword             string
	adminLogin, adminPassword string
	db                        *sql.DB
	now                       func() time.Time
	clientID                  int64
	verifier                  *oidc.IDTokenVerifier
}

func NewService(db *sql.DB, clientID, adminLogin, adminPassword string) *Service {
	ctx := oidc.ClientContext(context.Background(), &http.Client{Timeout: 8 * time.Second})
	s := newService(db, clientID, oidc.NewRemoteKeySet(ctx, issuer+"/.well-known/jwks.json"), time.Now)
	s.adminLogin, s.adminPassword = adminLogin, adminPassword
	return s
}

func newService(db *sql.DB, clientID string, keys oidc.KeySet, now func() time.Time) *Service {
	s := &Service{db: db, now: now}
	id, err := strconv.ParseInt(clientID, 10, 64)
	if err == nil && id > 0 && strconv.FormatInt(id, 10) == clientID {
		s.clientID = id
		s.verifier = oidc.NewVerifier(issuer, keys, &oidc.Config{ClientID: clientID, Now: now, SupportedSigningAlgs: []string{oidc.RS256}})
	}
	return s
}

func digest(key string) []byte {
	hash := sha256.Sum256([]byte(key))
	return hash[:]
}

// An unfinished registration cannot cross a change of Telegram application.
func (s *Service) attemptHash(attempt string) []byte {
	return digest(strconv.FormatInt(s.clientID, 10) + ":" + attempt)
}

func (s *Service) cancel(ctx context.Context, attempt string) error {
	return New(s.db).ClearAttempts(ctx, ClearAttemptsParams{AttemptHash: s.attemptHash(attempt), ExpiresAt: s.now()})
}

func (s *Service) begin(ctx context.Context, previous string) (attempt, nonce string, err error) {
	if s.verifier == nil {
		return "", "", unavailable
	}
	if err = s.cancel(ctx, previous); err != nil {
		return "", "", err
	}
	attempt, nonce = rand.Text(), rand.Text()
	err = New(s.db).StartAttempt(ctx, StartAttemptParams{AttemptHash: s.attemptHash(attempt), Nonce: nonce, ExpiresAt: s.now().Add(attemptTTL)})
	return
}

type session struct{ key, device string }

// A verified but unknown identity waits for explicit registration. The single
// use transition is bound both to the browser cookie and to the signed nonce.
func (s *Service) confirm(ctx context.Context, attempt, raw, device string) (*session, error) {
	if s.verifier == nil {
		return nil, unavailable
	}
	if attempt == "" {
		return nil, denied
	}
	token, err := s.verifier.Verify(ctx, raw)
	now := s.now().UTC()
	var claims struct {
		ID       int64           `json:"id"`
		Username json.RawMessage `json:"preferred_username"`
	}
	if err != nil || token.Nonce == "" || token.Subject == "" || len(token.Audience) != 1 ||
		token.IssuedAt.Before(now.Add(-attemptTTL)) || token.IssuedAt.After(now.Add(time.Minute)) || !now.Before(token.Expiry) ||
		token.Claims(&claims) != nil || claims.ID <= 0 {
		return nil, denied
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	q := New(tx)
	_, err = q.ConsumeProof(ctx, ConsumeProofParams{VerifiedID: sql.NullInt64{Int64: claims.ID, Valid: true}, VerifiedUsername: verifiedTelegramUsername(claims.Username), UsernameClaimPresent: claims.Username != nil, ExpiresAt: token.Expiry, AttemptHash: s.attemptHash(attempt), Nonce: token.Nonce, NowAt: now})
	if err != nil {
		return nil, err
	}
	account, err := q.FindAccount(ctx, claims.ID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, tx.Commit()
	}
	if err != nil {
		return nil, err
	}
	return s.finish(ctx, tx, attempt, token.Nonce, device, account)
}

// Accept only a signed profile claim that can form a plain Telegram username
// link. A missing or malformed optional claim is not an authentication failure.
func verifiedTelegramUsername(raw json.RawMessage) sql.NullString {
	var name string
	if json.Unmarshal(raw, &name) != nil || len(name) == 0 || len(name) > 32 {
		return sql.NullString{}
	}
	for _, c := range name {
		if !(c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '_') {
			return sql.NullString{}
		}
	}
	return sql.NullString{String: name, Valid: true}
}

func (s *Service) register(ctx context.Context, attempt, nonce, device string, ageConfirmed bool) (*session, error) {
	if !ageConfirmed {
		return nil, ageUnconfirmed
	}
	if s.verifier == nil {
		return nil, unavailable
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	return s.finish(ctx, tx, attempt, nonce, device, 0)
}

func (s *Service) finish(ctx context.Context, tx *sql.Tx, attempt, nonce, device string, account int64) (*session, error) {
	now := s.now().UTC()
	q := New(tx)
	binding, err := q.FinishAttempt(ctx, FinishAttemptParams{AttemptHash: s.attemptHash(attempt), Nonce: nonce, ExpiresAt: now})
	if err != nil {
		return nil, err
	}
	if account == 0 {
		account, err = q.RegisterAccount(ctx, binding.VerifiedID.Int64)
		if err != nil {
			return nil, err
		}
	}
	// Preserve the last verified username when an optional profile claim is
	// absent. A present but empty/unsafe claim explicitly clears the contact.
	// Only a successful verified login/registration commits this update.
	if binding.UsernameClaimPresent {
		if err = q.UpdateTelegramUsername(ctx, UpdateTelegramUsernameParams{AccountID: account, TelegramUsername: binding.VerifiedUsername}); err != nil {
			return nil, err
		}
	}
	return issueSiteSession(ctx, tx, device, account, now)
}

func issueSiteSession(ctx context.Context, tx *sql.Tx, device string, account int64, now time.Time) (*session, error) {
	q := New(tx)
	known, err := q.KnownDevice(ctx, KnownDeviceParams{AccountID: account, DeviceHash: digest(device)})
	if err != nil {
		return nil, err
	}
	if !known {
		device = rand.Text()
		if err = q.RememberDevice(ctx, RememberDeviceParams{AccountID: account, DeviceHash: digest(device), FirstLogin: now}); err != nil {
			return nil, err
		}
	}
	key := rand.Text()
	err = q.IssueSession(ctx, IssueSessionParams{SessionHash: digest(key), AccountID: account, DeviceHash: digest(device), SignedInAt: now, ExpiresAt: expires(now)})
	if err != nil {
		return nil, err
	}
	return &session{key, device}, tx.Commit()
}

func expires(t time.Time) time.Time {
	lastDay := time.Date(t.Year(), t.Month()+4, 0, t.Hour(), t.Minute(), t.Second(), t.Nanosecond(), t.Location())
	return lastDay.AddDate(0, 0, min(t.Day(), lastDay.Day())-lastDay.Day())
}

func (s *Service) CurrentAccount(ctx context.Context, key string) (int64, error) {
	return New(s.db).CurrentAccount(ctx, CurrentAccountParams{SessionHash: digest(key), ExpiresAt: s.now()})
}

func (s *Service) logout(ctx context.Context, key string) error {
	q := New(s.db)
	now, hash := s.now(), digest(key)
	count, err := q.SignOut(ctx, SignOutParams{SessionHash: hash, NowAt: now})
	if err == nil && count == 0 {
		count, err = q.SignOutAdmin(ctx, SignOutAdminParams{SessionHash: hash, NowAt: now})
	}
	if err == nil && count == 0 {
		return denied
	}
	return err
}
