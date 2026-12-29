package access_test

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"rodnik/access"
	"rodnik/tree"
	"testing"
	"time"
)

type browserThumbnailSigner struct{}

func (browserThumbnailSigner) SignThumbnail(_ context.Context, key string, ttl time.Duration) (string, error) {
	if key != "preview-fixture-sender" || ttl != 5*time.Minute {
		return "", errors.New("invalid fixture signing request")
	}
	return "https://thumbnail.invalid/sender.png", nil
}

// Wire the real tree routes to the same local login fixture. Browser tests
// intercept the isolated fixture thumbnail URL; no external request is made.
func TestBrowserSite(t *testing.T) {
	access.RunBrowserSite(t, func(mux *http.ServeMux, db *sql.DB, s *access.Service) {
		tree.RegisterWithThumbnailSigner(mux, db, s, browserThumbnailSigner{})
	})
}
