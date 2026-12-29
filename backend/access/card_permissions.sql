-- name: CardOwners :many
SELECT b.person_id, coalesce(a.last_heartbeat_at >= sqlc.arg(since_at)::timestamptz,false)
    OR EXISTS (SELECT 1 FROM account_sessions s WHERE s.account_id=a.id AND s.signed_in_at >= sqlc.arg(since_at)) AS active
FROM tree_bindings b JOIN accounts a ON a.id=b.account_id
WHERE b.tree_id=sqlc.arg(tree_id);
