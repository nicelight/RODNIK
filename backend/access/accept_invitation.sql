-- name: LockInvitationForAcceptance :one
SELECT i.id, i.tree_id, i.card_id, i.person_id
FROM invitations i JOIN tree_bindings b
 ON b.account_id=i.sender_id AND b.tree_id=i.tree_id
WHERE i.token_hash=$1 AND i.purpose='tree' AND i.state='active'
FOR UPDATE OF i FOR SHARE OF b;

-- name: ConsumeInvitation :one
UPDATE invitations SET state='used'
WHERE id=$1 AND purpose='tree' AND state='active'
RETURNING id;
