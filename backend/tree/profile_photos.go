package tree

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"rodnik/access"
)

const privatePhotoPurpose = "privateProfilePhoto"
const portraitPhotoPurpose = "profilePortrait"
const profileWriteTTL = 5 * time.Minute

// ProfilePhotos owns only Tree's profile photo archive. A pending row is both
// the durable upload intent and background work; a ready row is the immutable
// material. Cancellation never returns a row to pending.
type ProfilePhotos struct {
	db       *sql.DB
	accounts *access.Service
	storage  ProfilePhotoStorage
	now      func() time.Time
}

func NewProfilePhotos(db *sql.DB, accounts *access.Service, storage ProfilePhotoStorage) *ProfilePhotos {
	return &ProfilePhotos{db: db, accounts: accounts, storage: storage, now: time.Now}
}

type ProfilePhotoScope struct {
	TreeID   string `json:"treeId"`
	ViewerID string `json:"viewerPersonId"`
}
type ProfilePhotoStart struct {
	ProfilePhotoScope
	UploadID    string `json:"uploadId"`
	Size        int64  `json:"size"`
	SHA256      string `json:"sha256"`
	ContentType string `json:"contentType"`
}
type ProfilePhotoUploadResult struct {
	UploadID        string            `json:"uploadId"`
	UploadURL       string            `json:"uploadUrl,omitempty"`
	Headers         map[string]string `json:"headers,omitempty"`
	MaterialID      string            `json:"materialId,omitempty"`
	AppliedRevision *int32            `json:"appliedRevision,omitempty"`
	Card            *FamilyCard       `json:"card,omitempty"`
}
type PrivatePhoto struct {
	ID           string `json:"id"`
	ThumbnailURL string `json:"thumbnailUrl"`
}

func (s *ProfilePhotos) authorize(ctx context.Context, tx *sql.Tx, key, cardID string, scope ProfilePhotoScope) (access.Participation, []byte, error) {
	member, hash, err := s.accounts.ForProfilePhotoGrant(ctx, tx, key)
	if err != nil {
		return member, nil, err
	}
	err = s.checkOwner(ctx, tx, member, cardID, scope)
	return member, hash, err
}
func (s *ProfilePhotos) checkOwner(ctx context.Context, tx *sql.Tx, member access.Participation, cardID string, scope ProfilePhotoScope) error {
	if member.TreeID == "" || scope.TreeID != member.TreeID || scope.ViewerID != member.PersonID || cardID == "" {
		return access.ErrTreeAccess
	}
	ownerID, err := New(tx).OwnerCard(ctx, OwnerCardParams{TreeID: member.TreeID, PersonID: member.PersonID})
	if errors.Is(err, sql.ErrNoRows) {
		return access.ErrTreeAccess
	}
	if err != nil {
		return err
	}
	if ownerID != cardID {
		return access.ErrTreeAccess
	}
	return nil
}
func validUploadID(id string) bool {
	if len(id) < 1 || len(id) > 128 {
		return false
	}
	for _, c := range id {
		if !(c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-' || c == '_') {
			return false
		}
	}
	return true
}
func photoHash(input ProfilePhotoStart) ([]byte, error) {
	hash, err := hex.DecodeString(input.SHA256)
	if err != nil || len(hash) != 32 || strings.ToLower(input.SHA256) != input.SHA256 || !validUploadID(input.UploadID) || input.Size < 1 || input.Size > maxProfilePhotoBytes {
		return nil, errPhotoInvalid
	}
	switch input.ContentType {
	case "image/jpeg", "image/png", "image/gif":
		return hash, nil
	default:
		return nil, errPhotoInvalid
	}
}
func (s *ProfilePhotos) Start(ctx context.Context, key, cardID string, input ProfilePhotoStart) (ProfilePhotoUploadResult, error) {
	return s.start(ctx, key, cardID, input, privatePhotoPurpose, sql.NullInt32{})
}
func (s *ProfilePhotos) start(ctx context.Context, key, cardID string, input ProfilePhotoStart, purpose string, revision sql.NullInt32) (ProfilePhotoUploadResult, error) {
	result := ProfilePhotoUploadResult{UploadID: input.UploadID}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return result, err
	}
	defer tx.Rollback()
	member, hash, err := s.authorizeMedia(ctx, tx, key, cardID, input.ProfilePhotoScope, purpose)
	if err != nil {
		if purpose == portraitPhotoPurpose && errors.Is(err, access.ErrApprovalRequired) {
			if conflict := s.checkPortraitRevision(ctx, tx, ProfilePhotoUpload{TreeID: member.TreeID, CardID: cardID, RequestedRevision: revision}); conflict != nil {
				return result, conflict
			}
		}
		return result, err
	}
	fileHash, err := photoHash(input)
	if err != nil {
		return result, err
	}
	if s.storage == nil {
		return result, errors.New("profile photo storage unavailable")
	}
	q := New(tx)
	_, err = q.StartProfilePhoto(ctx, StartProfilePhotoParams{TreeID: member.TreeID, CardID: cardID, AuthorPersonID: member.PersonID, Purpose: purpose, UploadID: input.UploadID, GrantSessionHash: hash, SizeBytes: input.Size, Sha256: fileHash, ContentType: input.ContentType, WriteUntil: s.now().Add(profileWriteTTL), RequestedRevision: revision})
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return result, err
	}
	row, err := q.ReadProfilePhotoUpload(ctx, ReadProfilePhotoUploadParams{AuthorPersonID: member.PersonID, Purpose: purpose, UploadID: input.UploadID})
	if err != nil {
		return result, err
	}
	if row.TreeID != member.TreeID || row.CardID != cardID || row.SizeBytes != input.Size || !bytes.Equal(row.Sha256, fileHash) || row.ContentType != input.ContentType || row.RequestedRevision != revision {
		return result, errPhotoConflict
	}
	if row.State == "ready" {
		result.MaterialID = row.ID
		if purpose == portraitPhotoPurpose {
			if err = s.populatePortraitReceipt(ctx, tx, row, &result); err != nil {
				return result, err
			}
		}
		return result, tx.Commit()
	}
	if row.State != "pending" {
		return result, errPhotoConflict
	}
	if purpose == portraitPhotoPurpose {
		if err = s.checkPortraitRevision(ctx, tx, row); err != nil {
			return result, err
		}
	}
	// No new write grant may outlive the first grant; any retry uses the same
	// immutable checksum/key and rechecks both current and original authority.
	if err = s.originalAuthority(ctx, tx, row); err != nil {
		return result, err
	}
	ttl := row.WriteUntil.Sub(s.now()).Truncate(time.Second)
	if ttl < time.Second {
		return result, errPhotoPending
	}
	result.UploadURL, result.Headers, err = s.storage.SignUpload(ctx, row.ObjectKey, row.SizeBytes, row.Sha256, ttl)
	if err != nil {
		return result, err
	}
	return result, tx.Commit()
}
func (s *ProfilePhotos) originalAuthority(ctx context.Context, tx *sql.Tx, row ProfilePhotoUpload) error {
	member, err := s.accounts.CheckProfilePhotoGrant(ctx, tx, row.GrantSessionHash)
	if err != nil {
		return err
	}
	return s.checkMediaPermission(ctx, tx, member, row.CardID, ProfilePhotoScope{TreeID: row.TreeID, ViewerID: row.AuthorPersonID}, row.Purpose)
}
func (s *ProfilePhotos) Confirm(ctx context.Context, key, cardID, uploadID string, scope ProfilePhotoScope) (string, error) {
	return s.confirm(ctx, key, cardID, uploadID, scope, privatePhotoPurpose)
}
func (s *ProfilePhotos) confirm(ctx context.Context, key, cardID, uploadID string, scope ProfilePhotoScope, purpose string) (string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	member, _, err := s.authorizeMedia(ctx, tx, key, cardID, scope, purpose)
	if err != nil {
		return "", err
	}
	row, err := New(tx).ReadProfilePhotoUpload(ctx, ReadProfilePhotoUploadParams{AuthorPersonID: member.PersonID, Purpose: purpose, UploadID: uploadID})
	if errors.Is(err, sql.ErrNoRows) {
		return "", access.ErrTreeAccess
	}
	if err != nil {
		return "", err
	}
	if row.CardID != cardID || row.TreeID != member.TreeID {
		return "", access.ErrTreeAccess
	}
	if row.State == "ready" {
		return row.ID, tx.Commit()
	}
	if row.State != "pending" {
		return "", errPhotoConflict
	}
	if err = s.originalAuthority(ctx, tx, row); err != nil {
		return "", err
	}
	if err = tx.Commit(); err != nil {
		return "", err
	}
	if s.storage == nil {
		return "", errors.New("profile photo storage unavailable")
	}
	if err = s.storage.VerifyAndThumbnail(ctx, row.ObjectKey, row.ThumbnailKey, row.SizeBytes, row.Sha256, row.ContentType); err != nil {
		if errors.Is(err, errPhotoMissing) {
			if s.now().Before(row.WriteUntil) {
				return "", errPhotoPending
			}
			return s.rejectPhoto(ctx, key, cardID, scope, row, errPhotoConflict)
		}
		if errors.Is(err, errPhotoInvalid) {
			return s.rejectPhoto(ctx, key, cardID, scope, row, errPhotoInvalid)
		}
		return "", err
	}
	// Verify outside the DB transaction, then recheck current and original
	// permissions, lock the intent, and transition it exactly once.
	tx, err = s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	_, _, err = s.authorizeMedia(ctx, tx, key, cardID, scope, purpose)
	if err != nil {
		return "", err
	}
	id, err := s.commitVerified(ctx, tx, row)
	if purpose == portraitPhotoPurpose && errors.Is(err, errPhotoConflict) {
		_ = tx.Rollback()
		return s.rejectPhoto(ctx, key, cardID, scope, row, errPhotoConflict)
	}
	return id, err
}

// rejectPhoto records a terminal result only after rechecking the active viewer
// and locking the intent. A competing successful confirmation wins over a
// stale failure observation, and is returned as the original material.
func (s *ProfilePhotos) rejectPhoto(ctx context.Context, key, cardID string, scope ProfilePhotoScope, row ProfilePhotoUpload, reason error) (string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	if _, _, err = s.authorizeMedia(ctx, tx, key, cardID, scope, row.Purpose); err != nil {
		return "", err
	}
	q := New(tx)
	locked, err := q.LockProfilePhoto(ctx, row.ID)
	if err != nil {
		return "", err
	}
	if locked.State == "ready" {
		return locked.ID, tx.Commit()
	}
	if locked.State == "pending" {
		if err = q.SetProfilePhotoState(ctx, SetProfilePhotoStateParams{ID: row.ID, State: "cancelled", NextCheckAt: maxPhotoTime(row.WriteUntil, s.now())}); err != nil {
			return "", err
		}
	}
	if err = tx.Commit(); err != nil {
		return "", err
	}
	return "", reason
}

func (s *ProfilePhotos) commitVerified(ctx context.Context, tx *sql.Tx, row ProfilePhotoUpload) (string, error) {
	if err := s.originalAuthority(ctx, tx, row); err != nil {
		return "", err
	}
	q := New(tx)
	locked, err := q.LockProfilePhoto(ctx, row.ID)
	if err != nil {
		return "", err
	}
	if locked.State == "ready" {
		return locked.ID, tx.Commit()
	}
	if locked.State != "pending" {
		return "", errPhotoConflict
	}
	if row.Purpose == portraitPhotoPurpose {
		if err = s.applyPortrait(ctx, tx, locked); err != nil {
			return "", err
		}
	} else if err = q.SetProfilePhotoState(ctx, SetProfilePhotoStateParams{ID: row.ID, State: "ready", NextCheckAt: s.now()}); err != nil {
		return "", err
	}
	return locked.ID, tx.Commit()
}
func (s *ProfilePhotos) List(ctx context.Context, key, cardID string, scope ProfilePhotoScope) ([]PrivatePhoto, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	member, _, err := s.authorize(ctx, tx, key, cardID, scope)
	if err != nil {
		return nil, err
	}
	rows, err := New(tx).ListPrivateProfilePhotos(ctx, ListPrivateProfilePhotosParams{TreeID: member.TreeID, CardID: cardID, AuthorPersonID: member.PersonID})
	if err != nil {
		return nil, err
	}
	list := make([]PrivatePhoto, 0, len(rows))
	for _, row := range rows {
		if s.storage == nil {
			return nil, errors.New("profile photo storage unavailable")
		}
		link, err := s.storage.SignThumbnail(ctx, row.ThumbnailKey, 5*time.Minute)
		if err != nil {
			return nil, err
		}
		list = append(list, PrivatePhoto{ID: row.ID, ThumbnailURL: link})
	}
	return list, tx.Commit()
}
func (s *ProfilePhotos) Original(ctx context.Context, key, cardID, materialID string, scope ProfilePhotoScope) (string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	member, _, err := s.authorize(ctx, tx, key, cardID, scope)
	if err != nil {
		return "", err
	}
	row, err := New(tx).PrivateProfilePhoto(ctx, PrivateProfilePhotoParams{ID: materialID, TreeID: member.TreeID, CardID: cardID, AuthorPersonID: member.PersonID})
	if errors.Is(err, sql.ErrNoRows) {
		return "", access.ErrTreeAccess
	}
	if err != nil {
		return "", err
	}
	if s.storage == nil {
		return "", errors.New("profile photo storage unavailable")
	}
	link, err := s.storage.SignOriginal(ctx, row.ObjectKey, row.ContentType)
	if err != nil {
		return "", err
	}
	return link, tx.Commit()
}
