-- name: ListOwnInvitations :many
SELECT id FROM invitations
WHERE sender_id=$1 AND tree_id=$2 AND card_id=$3 AND purpose='tree' AND state='active'
ORDER BY id;

-- name: RevokeOwnInvitation :one
UPDATE invitations SET state='revoked'
WHERE id=$1 AND sender_id=$2 AND tree_id=$3 AND purpose='tree' AND state='active'
RETURNING id;

-- name: LockInvitationForRevoke :one
SELECT sender_id,tree_id,purpose,state FROM invitations WHERE id=$1 FOR UPDATE;
