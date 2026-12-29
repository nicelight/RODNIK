package access

import (
	"context"
	"crypto/subtle"
	"database/sql"
	"errors"
	"net/http"
	"slices"
	"strings"
)

// ConfigureStage is called only by the stage entry point, before serving requests.
func (s *Service) ConfigureStage(logins, password string) error {
	names := strings.Split(logins, ",")
	if len(names) != 16 || strings.TrimSpace(password) == "" {
		return denied
	}
	seen := map[string]bool{s.adminLogin: true}
	for _, name := range names {
		if seen[name] || name == "" || strings.TrimSpace(name) != name {
			return denied
		}
		seen[name] = true
	}
	s.stageLogins, s.stagePassword = names, password
	return nil
}

// RevokeStageSessions makes disabling stage login permanent for previously issued keys.
func (s *Service) RevokeStageSessions(ctx context.Context) error {
	return New(s.db).RevokeStageSessions(ctx, s.now().UTC())
}

func (s *Service) PrepareStageMember(ctx context.Context, tx *sql.Tx, key int, treeID, personID string) (int64, error) {
	if key < 1 || key > len(s.stageLogins) {
		return 0, denied
	}
	hash := digest(s.stageLogins[key-1])
	q := New(tx)
	account, err := q.StageAccount(ctx, StageAccountParams{StageKey: int32(key), LoginHash: hash})
	if errors.Is(err, sql.ErrNoRows) {
		// Unique constraints reject reuse of either identifier for another member.
		account, err = q.CreateStageAccount(ctx, CreateStageAccountParams{StageKey: int32(key), LoginHash: hash})
		if err != nil {
			return 0, err
		}
		if err = q.AddMembership(ctx, AddMembershipParams{AccountID: account, TreeID: treeID}); err != nil {
			return 0, err
		}
		return account, q.BindPerson(ctx, BindPersonParams{AccountID: account, TreeID: treeID, PersonID: personID})
	}
	current, err := participation(ctx, q, account, err)
	if err != nil {
		return 0, err
	}
	if current.TreeID != treeID || current.PersonID != personID {
		return 0, ErrTreeAccess
	}
	return account, nil
}

func (s *Service) signInStage(ctx context.Context, login, password, device string) (*session, error) {
	if s.stagePassword == "" || subtle.ConstantTimeCompare(digest(password), digest(s.stagePassword)) != 1 {
		return nil, denied
	}
	key := slices.Index(s.stageLogins, login) + 1
	if key == 0 {
		return nil, denied
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	account, err := New(tx).StageAccount(ctx, StageAccountParams{StageKey: int32(key), LoginHash: digest(login)})
	if err != nil {
		return nil, err
	}
	return issueSiteSession(ctx, tx, device, account, s.now().UTC())
}

func (h site) SignInStage(w http.ResponseWriter, r *http.Request, _ SignInStageParams) {
	if h.service.stagePassword == "" {
		w.WriteHeader(404)
		return
	}
	login, password, ok := readCredentials(w, r)
	if !ok {
		return
	}
	result, err := h.service.signInStage(r.Context(), login, password, cookie(r, deviceCookie))
	if !fail(w, err) {
		writeSession(w, result)
	}
}
