-- name: GetAccountPalette :one
SELECT a.palette FROM accounts a
JOIN account_sessions s ON s.account_id = a.id
WHERE s.channel = 'site' AND s.session_hash = $1
  AND s.revoked_at IS NULL AND s.expires_at > $2;

-- name: SetAccountPalette :one
UPDATE accounts SET palette = sqlc.arg(palette)
WHERE id = (
    SELECT account_id FROM account_sessions
    WHERE channel = 'site' AND session_hash = sqlc.arg(session_hash)
      AND revoked_at IS NULL AND expires_at > sqlc.arg(now_at)
    FOR SHARE
)
RETURNING palette;
