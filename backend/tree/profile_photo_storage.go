package tree

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"image"
	_ "image/gif"
	"image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/aws/smithy-go"
)

const maxProfilePhotoBytes = 32 << 20
const maxPhotoPixels = 32_000_000
const thumbnailSide = 240

var errPhotoMissing = errors.New("photo not uploaded")
var errPhotoInvalid = errors.New("invalid photo")
var errPhotoPending = errors.New("photo not yet available")
var errPhotoConflict = errors.New("photo upload conflict")

type ProfilePhotoStorage interface {
	ThumbnailSigner
	SignUpload(context.Context, string, int64, []byte, time.Duration) (string, map[string]string, error)
	VerifyAndThumbnail(context.Context, string, string, int64, []byte, string) error
	SignOriginal(context.Context, string, string) (string, error)
	Remove(context.Context, string) error
}

type s3ProfilePhotoStorage struct {
	s3ThumbnailSigner
	storage *s3.Client
}

// The same S3 client serves manually chosen thumbnails and the photo archive.
// It accepts only deployment configuration, never keys supplied by a browser.
func NewS3ProfilePhotoStorage(endpoint, region, bucket, accessKey, secretKey string) (ProfilePhotoStorage, error) {
	parsed, err := url.Parse(endpoint)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" || region == "" || bucket == "" || accessKey == "" || secretKey == "" {
		return nil, errors.New("invalid photo storage configuration")
	}
	cfg := aws.Config{Region: region, Credentials: aws.NewCredentialsCache(credentials.NewStaticCredentialsProvider(accessKey, secretKey, "")), HTTPClient: &http.Client{Timeout: 30 * time.Second}}
	client := s3.NewFromConfig(cfg, func(o *s3.Options) { o.BaseEndpoint = aws.String(endpoint); o.UsePathStyle = true })
	presign := s3.NewPresignClient(client, func(o *s3.PresignOptions) {
		o.Presigner = v4.NewSigner(func(options *v4.SignerOptions) { options.DisableHeaderHoisting = true })
	})
	return s3ProfilePhotoStorage{s3ThumbnailSigner: s3ThumbnailSigner{client: presign, bucket: bucket}, storage: client}, nil
}

func (s s3ProfilePhotoStorage) SignUpload(ctx context.Context, key string, size int64, hash []byte, ttl time.Duration) (string, map[string]string, error) {
	if ttl < time.Second || ttl > 5*time.Minute || key == "" || size <= 0 || size > maxProfilePhotoBytes || len(hash) != 32 {
		return "", nil, errPhotoInvalid
	}
	signed, err := s.client.PresignPutObject(ctx, &s3.PutObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key), IfNoneMatch: aws.String("*"), ChecksumSHA256: aws.String(base64.StdEncoding.EncodeToString(hash)), ContentLength: aws.Int64(size)}, func(o *s3.PresignOptions) { o.Expires = ttl })
	if err != nil {
		return "", nil, err
	}
	headers := map[string]string{}
	for name, values := range signed.SignedHeader {
		// The browser sets Host and Content-Length itself.
		if name != "Host" && name != "Content-Length" && len(values) == 1 {
			headers[name] = values[0]
		}
	}
	if signed.SignedHeader.Get("If-None-Match") != "*" || signed.SignedHeader.Get("X-Amz-Checksum-Sha256") != base64.StdEncoding.EncodeToString(hash) {
		return "", nil, errors.New("missing mandatory signed upload headers")
	}
	return signed.URL, headers, nil
}

func storageCode(err error, codes ...string) bool {
	var e smithy.APIError
	if !errors.As(err, &e) {
		return false
	}
	for _, code := range codes {
		if e.ErrorCode() == code {
			return true
		}
	}
	return false
}

func (s s3ProfilePhotoStorage) VerifyAndThumbnail(ctx context.Context, key, thumbnail string, size int64, hash []byte, contentType string) error {
	head, err := s.storage.HeadObject(ctx, &s3.HeadObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key), ChecksumMode: types.ChecksumModeEnabled})
	if storageCode(err, "NotFound", "NoSuchKey", "404") {
		return errPhotoMissing
	}
	if err != nil {
		return err
	}
	if size <= 0 || size > maxProfilePhotoBytes || aws.ToInt64(head.ContentLength) != size || aws.ToString(head.ChecksumSHA256) != base64.StdEncoding.EncodeToString(hash) {
		return errPhotoInvalid
	}
	// Repeating a verified upload never overwrites an earlier preview.
	// Validate the bytes as an actual bounded image, not merely a caller MIME.
	object, err := s.storage.GetObject(ctx, &s3.GetObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key)})
	if err != nil {
		return err
	}
	defer object.Body.Close()
	data, err := io.ReadAll(io.LimitReader(object.Body, size+1))
	if err != nil {
		return err
	}
	if int64(len(data)) != size {
		return errPhotoInvalid
	}
	preview, err := profileThumbnail(data, contentType)
	if err != nil {
		return err
	}
	_, err = s.storage.PutObject(ctx, &s3.PutObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(thumbnail), Body: bytes.NewReader(preview), ContentType: aws.String("image/jpeg"), IfNoneMatch: aws.String("*")})
	if storageCode(err, "PreconditionFailed", "412") {
		return nil
	}
	return err
}

func profileThumbnail(data []byte, contentType string) ([]byte, error) {
	conf, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || "image/"+format != contentType || conf.Width < 1 || conf.Height < 1 || conf.Width > maxPhotoPixels/conf.Height {
		return nil, errPhotoInvalid
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, errPhotoInvalid
	}
	w, h := conf.Width, conf.Height
	if w > h && w > thumbnailSide {
		h = max(1, h*thumbnailSide/w)
		w = thumbnailSide
	} else if h > thumbnailSide {
		w = max(1, w*thumbnailSide/h)
		h = thumbnailSide
	}
	thumb := image.NewRGBA(image.Rect(0, 0, w, h))
	bounds := img.Bounds()
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			thumb.Set(x, y, img.At(bounds.Min.X+x*bounds.Dx()/w, bounds.Min.Y+y*bounds.Dy()/h))
		}
	}
	var b bytes.Buffer
	if err = jpeg.Encode(&b, thumb, &jpeg.Options{Quality: 80}); err != nil {
		return nil, err
	}
	return b.Bytes(), nil
}

func (s s3ProfilePhotoStorage) SignOriginal(ctx context.Context, key, contentType string) (string, error) {
	signed, err := s.client.PresignGetObject(ctx, &s3.GetObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key), ResponseContentType: aws.String(contentType)}, func(o *s3.PresignOptions) { o.Expires = 5 * time.Minute })
	if err != nil {
		return "", err
	}
	return signed.URL, nil
}
func (s s3ProfilePhotoStorage) Remove(ctx context.Context, key string) error {
	_, err := s.storage.DeleteObject(ctx, &s3.DeleteObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key)})
	return err
}
