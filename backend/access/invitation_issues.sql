-- name: InsertInvitationIssue :exec
INSERT INTO invitation_issues(occurred_at,step,reason,source,account_id,feedback_key_hash)
VALUES ($1,$2,$3,$4,$5,$6);

-- name: LockInvitationSender :one
SELECT person_id FROM tree_bindings WHERE account_id=$1 AND tree_id=$2 FOR SHARE;
