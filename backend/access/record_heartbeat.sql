-- name: UpdateLastHeartbeat :execrows
UPDATE accounts
SET last_heartbeat_at = greatest(last_heartbeat_at, sqlc.arg(now_at)::timestamptz)
WHERE id = (
    SELECT account_id FROM account_sessions
    WHERE channel = 'site' AND session_hash = sqlc.arg(session_hash)
      AND revoked_at IS NULL AND expires_at > sqlc.arg(now_at)
    FOR SHARE
);
