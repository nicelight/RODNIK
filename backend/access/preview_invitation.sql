-- name: PreviewInvitationTarget :one
SELECT i.tree_id, i.card_id, i.person_id, b.person_id AS sender_person_id
FROM invitations i JOIN tree_bindings b
    ON b.account_id=i.sender_id AND b.tree_id=i.tree_id
WHERE i.token_hash=$1 AND i.purpose='tree' AND i.state='active'
    AND NOT EXISTS (SELECT 1 FROM tree_bindings WHERE tree_id=i.tree_id AND person_id=i.person_id)
FOR SHARE OF i, b;
