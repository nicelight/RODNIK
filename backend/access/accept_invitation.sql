-- name: LockInvitationForAcceptance :one
SELECT i.id,i.tree_id,i.card_id,i.person_id,i.sender_id,i.purpose,i.state
FROM invitations i WHERE i.token_hash=$1 FOR UPDATE OF i;

-- name: ConsumeInvitation :one
UPDATE invitations SET state='used'
WHERE id=$1 AND purpose='tree' AND state='active'
RETURNING id;
