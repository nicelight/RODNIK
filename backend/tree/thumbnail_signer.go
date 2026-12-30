package tree

import (
	"context"
	"errors"
	"net/url"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

type s3ThumbnailSigner struct {
	client *s3.PresignClient
	bucket string
}

// NewS3ThumbnailSigner creates a local presigner, not a storage client workflow.
// Endpoint, region and bucket are deployment configuration, with no vendor
// selected here. The credentials are not fetched from network services.
func NewS3ThumbnailSigner(endpoint, region, bucket, accessKey, secretKey string) (ThumbnailSigner, error) {
	parsed, err := url.Parse(endpoint)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" || region == "" || bucket == "" || accessKey == "" || secretKey == "" {
		return nil, errors.New("invalid thumbnail storage configuration")
	}
	cfg := aws.Config{Region: region, Credentials: aws.NewCredentialsCache(credentials.NewStaticCredentialsProvider(accessKey, secretKey, ""))}
	client := s3.NewFromConfig(cfg, func(o *s3.Options) { o.BaseEndpoint = aws.String(endpoint); o.UsePathStyle = true })
	return s3ThumbnailSigner{client: s3.NewPresignClient(client), bucket: bucket}, nil
}
func (s s3ThumbnailSigner) SignThumbnail(ctx context.Context, key string, ttl time.Duration) (string, error) {
	if key == "" || ttl != 5*time.Minute {
		return "", errors.New("invalid thumbnail signing scope")
	}
	signed, err := s.client.PresignGetObject(ctx, &s3.GetObjectInput{Bucket: aws.String(s.bucket), Key: aws.String(key)}, func(o *s3.PresignOptions) { o.Expires = ttl })
	if err != nil {
		return "", err
	}
	return signed.URL, nil
}
