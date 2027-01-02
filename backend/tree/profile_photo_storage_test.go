package tree

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"net/url"
	"strings"
	"testing"
	"time"
)

func testPhotoPNG(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 480, 240))
	img.Set(0, 0, color.RGBA{R: 200, A: 255})
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}
func TestProfilePhotoPresign(t *testing.T) {
	s, err := NewS3ProfilePhotoStorage("https://storage.invalid", "test-region", "private-bucket", "FAKE_ID", "FAKE_SECRET")
	if err != nil {
		t.Fatal(err)
	}
	hash := sha256.Sum256([]byte("synthetic photo"))
	raw, headers, err := s.SignUpload(context.Background(), "fixture/original", 15, hash[:], time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	u, err := url.Parse(raw)
	if err != nil {
		t.Fatal(err)
	}
	signed := u.Query().Get("X-Amz-SignedHeaders")
	if u.Query().Get("X-Amz-Expires") != "60" || u.Query().Get("X-Amz-Signature") == "" || !strings.Contains(signed, "content-length") || !strings.Contains(signed, "if-none-match") || !strings.Contains(signed, "x-amz-checksum-sha256") || headers["If-None-Match"] != "*" || headers["X-Amz-Checksum-Sha256"] != base64.StdEncoding.EncodeToString(hash[:]) {
		t.Fatal("incorrect conditional upload signature")
	}
	raw, err = s.SignOriginal(context.Background(), "fixture/original", "image/png")
	if err != nil {
		t.Fatal(err)
	}
	u, err = url.Parse(raw)
	if err != nil || u.Query().Get("X-Amz-Expires") != "300" || u.Query().Get("response-content-type") != "image/png" {
		t.Fatal("incorrect original signature")
	}
	if _, _, err = s.SignUpload(context.Background(), "fixture/original", 15, hash[:], time.Hour); err == nil {
		t.Fatal("accepted broad upload TTL")
	}
}
func TestProfilePhotoThumbnail(t *testing.T) {
	data := testPhotoPNG(t)
	thumb, err := profileThumbnail(data, "image/png")
	if err != nil {
		t.Fatal(err)
	}
	conf, err := jpeg.DecodeConfig(bytes.NewReader(thumb))
	if err != nil || conf.Width != 240 || conf.Height != 120 {
		t.Fatalf("bad preview: %+v %v", conf, err)
	}
	if _, err := profileThumbnail(data, "image/jpeg"); err != errPhotoInvalid {
		t.Fatal("mismatched MIME accepted")
	}
	if _, err := profileThumbnail([]byte("not an image"), "image/png"); err != errPhotoInvalid {
		t.Fatal("non-image accepted")
	}
}
