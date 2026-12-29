-- name: StageAccount :one
SELECT id FROM accounts WHERE stage_key = sqlc.arg(stage_key)::integer AND stage_login_hash=sqlc.arg(login_hash)::bytea;

-- name: CreateStageAccount :one
INSERT INTO accounts(stage_key,stage_login_hash) VALUES (sqlc.arg(stage_key)::integer,sqlc.arg(login_hash)::bytea) RETURNING id;
