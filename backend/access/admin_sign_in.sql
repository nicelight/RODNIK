-- name: IssueAdminSession :exec
INSERT INTO admin_sessions (session_hash, device_hash, signed_in_at, expires_at)
VALUES ($1, $2, $3, $4);

-- name: IsAdmin :one
SELECT EXISTS(SELECT 1 FROM admin_sessions
WHERE session_hash = $1 AND revoked_at IS NULL AND expires_at > $2);

-- name: SignOutAdmin :execrows
UPDATE admin_sessions SET revoked_at = sqlc.arg(now_at)::timestamptz
WHERE session_hash = $1 AND revoked_at IS NULL AND expires_at > sqlc.arg(now_at);
