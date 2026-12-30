-- name: LockInvitationFeedback :one
SELECT feedback_phone,feedback_message FROM invitation_issues
WHERE feedback_key_hash=$1 FOR UPDATE;

-- name: StoreInvitationFeedback :execrows
UPDATE invitation_issues SET feedback_phone=$2,feedback_message=$3
WHERE feedback_key_hash=$1 AND feedback_phone IS NULL AND feedback_message IS NULL;
