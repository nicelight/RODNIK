-- name: CountAccounts :one
SELECT
    (SELECT count(*) FROM accounts WHERE last_heartbeat_at > sqlc.arg(cutoff)::timestamptz) AS online,
    (SELECT count(*) FROM accounts) AS registered;
