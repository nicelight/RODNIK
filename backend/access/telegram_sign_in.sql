-- name: ClearAttempts :exec
DELETE FROM telegram_attempts WHERE attempt_hash = $1 OR expires_at <= $2;

-- name: StartAttempt :exec
INSERT INTO telegram_attempts (attempt_hash, nonce, expires_at) VALUES ($1, $2, $3);

-- name: ConsumeProof :one
UPDATE telegram_attempts SET verified_id = sqlc.arg(verified_id), verified_username = sqlc.narg(verified_username), username_claim_present = sqlc.arg(username_claim_present), expires_at = least(expires_at, sqlc.arg(expires_at))
WHERE attempt_hash = sqlc.arg(attempt_hash) AND nonce = sqlc.arg(nonce) AND verified_id IS NULL AND expires_at > sqlc.arg(now_at)
RETURNING nonce;

-- name: FinishAttempt :one
DELETE FROM telegram_attempts
WHERE attempt_hash = $1 AND nonce = $2 AND verified_id IS NOT NULL AND expires_at > $3
RETURNING verified_id, verified_username, username_claim_present;

-- name: FindAccount :one
SELECT id FROM accounts WHERE telegram_id = sqlc.arg(telegram_id)::bigint;

-- name: RegisterAccount :one
INSERT INTO accounts (telegram_id) VALUES (sqlc.arg(telegram_id)::bigint)
ON CONFLICT (telegram_id) DO UPDATE SET telegram_id = EXCLUDED.telegram_id
RETURNING id;

-- name: UpdateTelegramUsername :exec
UPDATE accounts SET telegram_username = sqlc.narg(telegram_username) WHERE id=sqlc.arg(account_id);

-- name: KnownDevice :one
SELECT EXISTS(SELECT 1 FROM account_devices WHERE account_id = $1 AND channel = 'site' AND device_hash = $2);

-- name: RememberDevice :exec
INSERT INTO account_devices (account_id, channel, device_hash, first_login)
VALUES ($1, 'site', $2, $3) ON CONFLICT DO NOTHING;

-- name: IssueSession :exec
INSERT INTO account_sessions (session_hash, account_id, channel, device_hash, signed_in_at, expires_at)
VALUES ($1, $2, 'site', $3, $4, $5);

-- name: CurrentAccount :one
SELECT account_id FROM account_sessions
WHERE channel = 'site' AND session_hash = $1 AND revoked_at IS NULL AND expires_at > $2;

-- name: SignOut :execrows
UPDATE account_sessions SET revoked_at = sqlc.arg(now_at)::timestamptz
WHERE channel = 'site' AND session_hash = $1 AND revoked_at IS NULL AND expires_at > sqlc.arg(now_at);
