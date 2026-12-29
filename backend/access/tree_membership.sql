-- name: LockFounder :one
SELECT a.id FROM accounts a JOIN account_sessions s ON s.account_id=a.id
WHERE s.channel='site' AND s.session_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>$2
FOR UPDATE OF a FOR SHARE OF s;

-- name: Membership :one
SELECT m.tree_id, b.person_id FROM tree_memberships m
LEFT JOIN tree_bindings b USING(account_id,tree_id)
WHERE m.account_id=$1;

-- name: AddMembership :exec
INSERT INTO tree_memberships(account_id,tree_id) VALUES ($1,$2);

-- name: BindPerson :exec
INSERT INTO tree_bindings(account_id,tree_id,person_id) VALUES ($1,$2,$3);
