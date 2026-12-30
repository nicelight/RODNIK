package tree

import (
	"net/url"
	"testing"
	"time"
)

func TestThumbnailSigner(t *testing.T) {
	signer, err := NewS3ThumbnailSigner("https://storage.invalid", "test-region", "private-bucket", "FAKE_ID", "FAKE_SECRET")
	if err != nil {
		t.Fatal("could not configure fixture signer")
	}
	raw, err := signer.SignThumbnail(t.Context(), "thumbnails/sender.png", 5*time.Minute)
	if err != nil {
		t.Fatal("could not sign fixture")
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host != "storage.invalid" || u.Path != "/private-bucket/thumbnails/sender.png" || u.Query().Get("X-Amz-Expires") != "300" || u.Query().Get("X-Amz-Signature") == "" {
		t.Fatal("unexpected signed URL shape")
	}
	if _, err = signer.SignThumbnail(t.Context(), "thumbnails/sender.png", time.Hour); err == nil {
		t.Fatal("accepted wider TTL")
	}
	if _, err = NewS3ThumbnailSigner("http://storage.invalid", "r", "bucket", "id", "secret"); err == nil {
		t.Fatal("accepted insecure endpoint")
	}
}
