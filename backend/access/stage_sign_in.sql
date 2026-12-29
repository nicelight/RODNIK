-- name: StageAccount :one
SELECT id FROM accounts WHERE stage_key = sqlc.arg(stage_key)::integer AND stage_login_hash=sqlc.arg(login_hash)::bytea;

-- name: CreateStageAccount :one
INSERT INTO accounts(stage_key,stage_login_hash) VALUES (sqlc.arg(stage_key)::integer,sqlc.arg(login_hash)::bytea) RETURNING id;

-- name: RevokeStageSessions :exec
UPDATE account_sessions s
SET revoked_at = sqlc.arg(now_at)::timestamptz
FROM accounts a
WHERE a.id = s.account_id AND a.stage_key IS NOT NULL AND s.revoked_at IS NULL;
