-- name: StartProfilePhoto :one
INSERT INTO profile_photo_uploads(tree_id,card_id,author_person_id,purpose,upload_id,grant_session_hash,size_bytes,sha256,content_type,write_until,requested_revision)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
ON CONFLICT(author_person_id,purpose,upload_id) DO NOTHING
RETURNING id;

-- name: ReadProfilePhotoUpload :one
SELECT * FROM profile_photo_uploads
WHERE author_person_id=$1 AND purpose=$2 AND upload_id=$3;

-- name: LockProfilePhoto :one
SELECT * FROM profile_photo_uploads WHERE id=$1 FOR UPDATE;

-- name: ListPrivateProfilePhotos :many
SELECT id, thumbnail_key FROM profile_photo_uploads
WHERE tree_id=$1 AND card_id=$2 AND author_person_id=$3 AND purpose='privateProfilePhoto' AND state='ready' ORDER BY id;

-- name: PrivateProfilePhoto :one
SELECT object_key, content_type FROM profile_photo_uploads
WHERE tree_id=$1 AND card_id=$2 AND author_person_id=$3 AND purpose='privateProfilePhoto' AND state='ready' AND id=$4;

-- name: SetProfilePhotoState :exec
UPDATE profile_photo_uploads SET state=$2, next_check_at=sqlc.arg(next_check_at) WHERE id=$1 AND state='pending';

-- name: DueProfilePhotos :many
SELECT * FROM profile_photo_uploads WHERE state <> 'ready' AND next_check_at <= now() ORDER BY next_check_at LIMIT 50;

-- name: DeferProfilePhotoCheck :exec
UPDATE profile_photo_uploads SET next_check_at=$2 WHERE id=$1 AND state=$3;
