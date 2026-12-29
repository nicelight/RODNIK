-- name: SelectAccountPage :many
WITH selected AS NOT MATERIALIZED (
    SELECT id, last_heartbeat_at
    FROM accounts
    WHERE NOT sqlc.arg(online)::boolean OR last_heartbeat_at > sqlc.arg(cutoff)::timestamptz
), page_rows AS (
    SELECT id, last_heartbeat_at FROM selected
    ORDER BY id LIMIT 50 OFFSET sqlc.arg(skip_rows)::bigint
)
SELECT totals.total, COALESCE(p.id::text, '')::text AS account_id, p.last_heartbeat_at
FROM (SELECT count(*) AS total FROM selected) totals
LEFT JOIN page_rows p ON true
ORDER BY p.id;
