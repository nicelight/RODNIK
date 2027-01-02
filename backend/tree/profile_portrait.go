package tree

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"rodnik/access"
)

func (s *ProfilePhotos) authorizeMedia(ctx context.Context, tx *sql.Tx, key, cardID string, scope ProfilePhotoScope, purpose string) (access.Participation, []byte, error) {
	member, hash, err := s.accounts.ForProfilePhotoGrant(ctx, tx, key)
	if err != nil {
		return member, nil, err
	}
	return member, hash, s.checkMediaPermission(ctx, tx, member, cardID, scope, purpose)
}
func (s *ProfilePhotos) checkMediaPermission(ctx context.Context, tx *sql.Tx, member access.Participation, cardID string, scope ProfilePhotoScope, purpose string) error {
	if purpose == privatePhotoPurpose {
		return s.checkOwner(ctx, tx, member, cardID, scope)
	}
	if purpose != portraitPhotoPurpose || member.TreeID == "" || member.TreeID != scope.TreeID || member.PersonID != scope.ViewerID || cardID == "" {
		return access.ErrTreeAccess
	}
	q := New(tx)
	card, err := q.LockNameCard(ctx, LockNameCardParams{TreeID: member.TreeID, ID: cardID})
	if errors.Is(err, sql.ErrNoRows) {
		return access.ErrTreeAccess
	}
	if err != nil {
		return err
	}
	return checkCardEdit(ctx, q, s.accounts, tx, member, card)
}
func (s *ProfilePhotos) checkPortraitRevision(ctx context.Context, tx *sql.Tx, row ProfilePhotoUpload) error {
	card, err := New(tx).LockNameCard(ctx, LockNameCardParams{TreeID: row.TreeID, ID: row.CardID})
	if err != nil {
		return err
	}
	if !row.RequestedRevision.Valid || card.Revision != row.RequestedRevision.Int32 {
		return errPhotoConflict
	}
	return nil
}
func portraitDescriptor(manual bool, material, key sql.NullString) *CardPortrait {
	if !manual {
		return nil
	}
	state := CardPortraitState("cleared")
	if key.Valid {
		state = CardPortraitState("manual")
	}
	p := &CardPortrait{State: state}
	if material.Valid {
		p.MaterialId = &material.String
	}
	return p
}
func signPortrait(ctx context.Context, signer ThumbnailSigner, card *FamilyCard, key sql.NullString) {
	if card.Portrait == nil || card.Portrait.State != "manual" || !key.Valid || signer == nil {
		return
	}
	if link, err := signer.SignThumbnail(ctx, key.String, 5*time.Minute); err == nil && link != "" {
		card.Portrait.ThumbnailUrl = &link
	}
}
func (s Service) signCardPortrait(ctx context.Context, card *FamilyCard, key sql.NullString) {
	signPortrait(ctx, s.thumbnailSigner, card, key)
}
func (s *ProfilePhotos) currentPortraitCard(ctx context.Context, tx *sql.Tx, treeID, cardID string) (FamilyCard, error) {
	row, err := New(tx).PersonProfileCard(ctx, PersonProfileCardParams{TreeID: treeID, ID: cardID})
	if errors.Is(err, sql.ErrNoRows) {
		return FamilyCard{}, access.ErrTreeAccess
	}
	if err != nil {
		return FamilyCard{}, err
	}
	card := FamilyCard{Id: row.ID, PersonId: row.PersonID, Name: row.Name, Revision: row.Revision, Portrait: portraitDescriptor(row.PortraitManual, row.PortraitMaterialID, row.ThumbnailKey)}
	if err = json.Unmarshal(row.Variants, &card.Variants); err != nil {
		return FamilyCard{}, err
	}
	signPortrait(ctx, s.storage, &card, row.ThumbnailKey)
	return card, nil
}
func (s *ProfilePhotos) populatePortraitReceipt(ctx context.Context, tx *sql.Tx, row ProfilePhotoUpload, result *ProfilePhotoUploadResult) error {
	if !row.AppliedRevision.Valid {
		return errors.New("missing applied revision")
	}
	card, err := s.currentPortraitCard(ctx, tx, row.TreeID, row.CardID)
	if err != nil {
		return err
	}
	result.MaterialID = row.ID
	result.AppliedRevision = &row.AppliedRevision.Int32
	result.Card = &card
	return nil
}
func (s *ProfilePhotos) StartPortrait(ctx context.Context, key, cardID string, input ProfilePhotoStart, revision int32) (ProfilePhotoUploadResult, error) {
	if revision < 1 {
		return ProfilePhotoUploadResult{}, errPhotoInvalid
	}
	return s.start(ctx, key, cardID, input, portraitPhotoPurpose, sql.NullInt32{Int32: revision, Valid: true})
}
func (s *ProfilePhotos) ConfirmPortrait(ctx context.Context, key, cardID, uploadID string, scope ProfilePhotoScope) (ProfilePhotoUploadResult, error) {
	result := ProfilePhotoUploadResult{UploadID: uploadID}
	_, err := s.confirm(ctx, key, cardID, uploadID, scope, portraitPhotoPurpose)
	if err != nil {
		return result, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return result, err
	}
	defer tx.Rollback()
	member, _, err := s.authorizeMedia(ctx, tx, key, cardID, scope, portraitPhotoPurpose)
	if err != nil {
		return result, err
	}
	row, err := New(tx).ReadProfilePhotoUpload(ctx, ReadProfilePhotoUploadParams{AuthorPersonID: member.PersonID, Purpose: portraitPhotoPurpose, UploadID: uploadID})
	if err != nil {
		return result, err
	}
	if row.CardID != cardID || row.TreeID != member.TreeID || row.State != "ready" {
		return result, access.ErrTreeAccess
	}
	if err = s.populatePortraitReceipt(ctx, tx, row, &result); err != nil {
		return result, err
	}
	return result, tx.Commit()
}
func portraitHistory(ctx context.Context, q *Queries, cardID, author string, revision int32, old, next *CardPortrait) error {
	before, err := json.Marshal(old)
	if err != nil {
		return err
	}
	after, err := json.Marshal(next)
	if err != nil {
		return err
	}
	return recordProfileChanges(ctx, q, cardID, author, revision, []profileChange{{FieldID: "portrait", OldValue: before, NewValue: after}})
}
func (s *ProfilePhotos) applyPortrait(ctx context.Context, tx *sql.Tx, row ProfilePhotoUpload) error {
	if err := s.checkPortraitRevision(ctx, tx, row); err != nil {
		return err
	}
	q := New(tx)
	current, err := q.PersonProfileCard(ctx, PersonProfileCardParams{TreeID: row.TreeID, ID: row.CardID})
	if err != nil {
		return err
	}
	old := portraitDescriptor(current.PortraitManual, current.PortraitMaterialID, current.ThumbnailKey)
	key := sql.NullString{Valid: true, String: row.ThumbnailKey}
	material := sql.NullString{Valid: true, String: row.ID}
	rev := current.Revision + 1
	if err = q.ApplyPortraitBinding(ctx, ApplyPortraitBindingParams{CardID: row.CardID, MaterialID: material, ThumbnailKey: key}); err != nil {
		return err
	}
	if err = q.ApplyPortraitReceipt(ctx, ApplyPortraitReceiptParams{ID: row.ID, AppliedRevision: sql.NullInt32{Valid: true, Int32: rev}}); err != nil {
		return err
	}
	return portraitHistory(ctx, q, row.CardID, row.AuthorPersonID, rev, old, portraitDescriptor(true, material, key))
}
func (s *ProfilePhotos) ClearPortrait(ctx context.Context, key, cardID string, scope ProfilePhotoScope, revision int32) (FamilyCard, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return FamilyCard{}, err
	}
	defer tx.Rollback()
	member, _, err := s.authorizeMedia(ctx, tx, key, cardID, scope, portraitPhotoPurpose)
	if err != nil {
		if errors.Is(err, access.ErrApprovalRequired) {
			if conflict := s.checkPortraitRevision(ctx, tx, ProfilePhotoUpload{TreeID: member.TreeID, CardID: cardID, RequestedRevision: sql.NullInt32{Valid: true, Int32: revision}}); conflict != nil {
				return FamilyCard{}, conflict
			}
		}
		return FamilyCard{}, err
	}
	q := New(tx)
	current, err := q.PersonProfileCard(ctx, PersonProfileCardParams{TreeID: member.TreeID, ID: cardID})
	if err != nil {
		return FamilyCard{}, err
	}
	if current.Revision != revision {
		return FamilyCard{}, errPhotoConflict
	}
	old := portraitDescriptor(current.PortraitManual, current.PortraitMaterialID, current.ThumbnailKey)
	if old == nil || old.State != "cleared" {
		if err = q.ApplyPortraitBinding(ctx, ApplyPortraitBindingParams{CardID: cardID}); err != nil {
			return FamilyCard{}, err
		}
		if err = portraitHistory(ctx, q, cardID, member.PersonID, current.Revision+1, old, portraitDescriptor(true, sql.NullString{}, sql.NullString{})); err != nil {
			return FamilyCard{}, err
		}
	}
	card, err := s.currentPortraitCard(ctx, tx, member.TreeID, cardID)
	if err != nil {
		return card, err
	}
	return card, tx.Commit()
}
func (s *ProfilePhotos) readPortraitScope(ctx context.Context, tx *sql.Tx, key string, scope ProfilePhotoScope) (access.Participation, error) {
	member, _, err := s.accounts.ForProfilePhotoGrant(ctx, tx, key)
	if err != nil {
		return member, err
	}
	if member.TreeID == "" || member.TreeID != scope.TreeID || member.PersonID != scope.ViewerID {
		return member, access.ErrTreeAccess
	}
	return member, nil
}
func (s *ProfilePhotos) ReadPortrait(ctx context.Context, key, cardID string, scope ProfilePhotoScope) (FamilyCard, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return FamilyCard{}, err
	}
	defer tx.Rollback()
	member, err := s.readPortraitScope(ctx, tx, key, scope)
	if err != nil {
		return FamilyCard{}, err
	}
	card, err := s.currentPortraitCard(ctx, tx, member.TreeID, cardID)
	if err != nil {
		return card, err
	}
	return card, tx.Commit()
}
func (s *ProfilePhotos) OriginalPortrait(ctx context.Context, key, cardID string, scope ProfilePhotoScope) (string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	member, err := s.readPortraitScope(ctx, tx, key, scope)
	if err != nil {
		return "", err
	}
	row, err := New(tx).ReadCurrentPortraitOriginal(ctx, ReadCurrentPortraitOriginalParams{ID: cardID, TreeID: member.TreeID})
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
