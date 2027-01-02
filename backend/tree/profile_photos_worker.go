package tree

import (
	"context"
	"errors"
	"rodnik/access"
	"time"
)

// Run processes work saved in the database in the same Go process. It does not
// depend on a browser request, in-memory upload map, or a separate service.
func (s *ProfilePhotos) Run(ctx context.Context) {
	if s.storage == nil {
		return
	}
	tick := time.NewTicker(5 * time.Second)
	defer tick.Stop()
	for {
		if ctx.Err() != nil {
			return
		}
		s.Sweep(ctx)
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}
func photoDenied(err error) bool {
	return errors.Is(err, access.ErrSession) || errors.Is(err, access.ErrTreeAccess) || errors.Is(err, access.ErrApprovalRequired)
}

// Sweep processes a bounded batch. A failed external call leaves the durable
// intent in place for retry; no signed URL or object content is logged.
func (s *ProfilePhotos) Sweep(ctx context.Context) error {
	if s.storage == nil {
		return nil
	}
	rows, err := New(s.db).DueProfilePhotos(ctx)
	if err != nil {
		return err
	}
	var result error
	for _, row := range rows {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		workCtx, cancel := context.WithTimeout(ctx, 45*time.Second)
		err = s.processPhoto(workCtx, row)
		cancel()
		if err != nil {
			result = errors.Join(result, err)
			_ = New(s.db).DeferProfilePhotoCheck(ctx, DeferProfilePhotoCheckParams{ID: row.ID, NextCheckAt: s.now().Add(30 * time.Second), State: row.State})
		}
	}
	return result
}
func (s *ProfilePhotos) processPhoto(ctx context.Context, row ProfilePhotoUpload) error {
	if row.State == "cancelled" {
		if s.now().Before(row.WriteUntil) {
			return New(s.db).DeferProfilePhotoCheck(ctx, DeferProfilePhotoCheckParams{ID: row.ID, State: row.State, NextCheckAt: row.WriteUntil})
		}
		if err := s.storage.Remove(ctx, row.ObjectKey); err != nil {
			return err
		}
		if err := s.storage.Remove(ctx, row.ThumbnailKey); err != nil {
			return err
		}
		// Retain the intent/key tombstone: a PUT begun before expiration may
		// arrive late. Subsequent checks delete only this cancelled object's keys.
		return New(s.db).DeferProfilePhotoCheck(ctx, DeferProfilePhotoCheckParams{ID: row.ID, State: row.State, NextCheckAt: s.now().Add(time.Hour)})
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	err = s.originalAuthority(ctx, tx, row)
	if photoDenied(err) {
		_ = tx.Rollback()
		return s.cancelPhoto(ctx, row)
	}
	if err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	err = s.storage.VerifyAndThumbnail(ctx, row.ObjectKey, row.ThumbnailKey, row.SizeBytes, row.Sha256, row.ContentType)
	if errors.Is(err, errPhotoInvalid) || (errors.Is(err, errPhotoMissing) && !s.now().Before(row.WriteUntil)) {
		return s.cancelPhoto(ctx, row)
	}
	if errors.Is(err, errPhotoMissing) {
		return New(s.db).DeferProfilePhotoCheck(ctx, DeferProfilePhotoCheckParams{ID: row.ID, State: "pending", NextCheckAt: s.now().Add(5 * time.Second)})
	}
	if err != nil {
		return err
	}
	tx, err = s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, err = s.commitVerified(ctx, tx, row)
	if photoDenied(err) {
		_ = tx.Rollback()
		return s.cancelPhoto(ctx, row)
	}
	if errors.Is(err, errPhotoConflict) {
		_ = tx.Rollback()
		return s.cancelPhoto(ctx, row)
	}
	return err
}
func (s *ProfilePhotos) cancelPhoto(ctx context.Context, row ProfilePhotoUpload) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	q := New(tx)
	locked, err := q.LockProfilePhoto(ctx, row.ID)
	if err != nil {
		return err
	}
	if locked.State != "pending" {
		return nil
	}
	if err = q.SetProfilePhotoState(ctx, SetProfilePhotoStateParams{ID: row.ID, State: "cancelled", NextCheckAt: maxPhotoTime(row.WriteUntil, s.now())}); err != nil {
		return err
	}
	return tx.Commit()
}
func maxPhotoTime(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}
