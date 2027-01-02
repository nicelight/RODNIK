package tree

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"
)

// Run only against an explicitly configured isolated, private local S3 bucket.
// Use a trusted test TLS certificate, CORS for the site, and no production keys.
// Example: RODNIK_TEST_S3_ENDPOINT=https://localhost:9000
// RODNIK_TEST_S3_BUCKET=rodnik-test-photos RODNIK_TEST_S3_REGION=us-east-1
// RODNIK_TEST_S3_ACCESS_KEY=... RODNIK_TEST_S3_SECRET_KEY=...
// go -C backend test ./tree -run '^TestProfilePhotoLocalS3$' -timeout 8m -count=1
func TestProfilePhotoLocalS3(t *testing.T) {
	endpoint := os.Getenv("RODNIK_TEST_S3_ENDPOINT")
	if endpoint == "" {
		t.Skip("private local S3 test endpoint not configured")
	}
	bucket := os.Getenv("RODNIK_TEST_S3_BUCKET")
	u, err := url.Parse(endpoint)
	if err != nil || u.Scheme != "https" || !(u.Hostname() == "localhost" || net.ParseIP(u.Hostname()).IsLoopback()) || !strings.HasPrefix(bucket, "rodnik-test-") {
		t.Fatal("expected HTTPS loopback and isolated rodnik-test-* bucket")
	}
	storage, err := NewS3ProfilePhotoStorage(endpoint, os.Getenv("RODNIK_TEST_S3_REGION"), bucket, os.Getenv("RODNIK_TEST_S3_ACCESS_KEY"), os.Getenv("RODNIK_TEST_S3_SECRET_KEY"))
	if err != nil {
		t.Fatal(err)
	}
	// A random test prefix ensures cleanup only affects this test's own objects.
	key := "test-profile/" + rand.Text() + "/original"
	thumb := key + "-thumb"
	t.Cleanup(func() {
		cleanup, cancel := context.WithTimeout(context.Background(), time.Minute)
		defer cancel()
		if err := storage.Remove(cleanup, key); err != nil {
			t.Error("original cleanup failed")
		}
		if err := storage.Remove(cleanup, thumb); err != nil {
			t.Error("thumbnail cleanup failed")
		}
	})
	data := testPhotoPNG(t)
	hash := sha256.Sum256(data)
	signed, headers, err := storage.SignUpload(t.Context(), key, int64(len(data)), hash[:], 5*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	client := &http.Client{Timeout: 20 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	request := func(method, raw string, body []byte, headers map[string]string) (int, []byte) {
		t.Helper()
		r, err := http.NewRequestWithContext(t.Context(), method, raw, bytes.NewReader(body))
		if err != nil {
			t.Fatal("invalid request")
		}
		for name, v := range headers {
			r.Header.Set(name, v)
		}
		r.Header.Set("Cache-Control", "no-cache")
		response, err := client.Do(r)
		if err != nil {
			t.Fatal("local storage request failed")
		}
		defer response.Body.Close()
		content, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
		if err != nil {
			t.Fatal("local storage response failed")
		}
		return response.StatusCode, content
	}
	if status, _ := request("PUT", signed, data, headers); status != 200 && status != 201 {
		t.Fatalf("conditional PUT returned %d", status)
	}
	if status, _ := request("PUT", signed, data, headers); status != 412 && status != 409 {
		t.Fatalf("overwrite allowed/status %d", status)
	}
	if err = storage.VerifyAndThumbnail(t.Context(), key, thumb, int64(len(data)), hash[:], "image/png"); err != nil {
		t.Fatal("HEAD/checksum/thumbnail failed")
	}
	if err = storage.VerifyAndThumbnail(t.Context(), key, thumb, int64(len(data)), hash[:], "image/png"); err != nil {
		t.Fatal("repeat verification failed")
	}
	original, err := storage.SignOriginal(t.Context(), key, "image/png")
	if err != nil {
		t.Fatal(err)
	}
	if status, content := request("GET", original, nil, nil); status != 200 || !bytes.Equal(content, data) {
		t.Fatalf("original differs/status %d", status)
	}
	thumbnail, err := storage.SignThumbnail(t.Context(), thumb, 5*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	if status, content := request("GET", thumbnail, nil, nil); status != 200 || bytes.Equal(content, data) || len(content) == 0 {
		t.Fatalf("thumbnail differs/status %d", status)
	}
	unsigned, err := url.Parse(original)
	if err != nil {
		t.Fatal(err)
	}
	unsigned.RawQuery = ""
	if status, _ := request("GET", unsigned.String(), nil, nil); status != 401 && status != 403 {
		t.Fatalf("unsigned original accessible/status %d", status)
	}
	// A previously issued URL has precisely its normal five-minute lifespan.
	// No cache: a new Range request after the expiry must fail at storage.
	time.Sleep(5*time.Minute + 2*time.Second)
	if status, _ := request("GET", original, nil, map[string]string{"Range": "bytes=0-1"}); status != 401 && status != 403 {
		t.Fatalf("expired URL accessible/status %d", status)
	}
}
