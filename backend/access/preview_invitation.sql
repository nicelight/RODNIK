-- name: PreviewInvitationTarget :one
SELECT i.tree_id,i.card_id,i.person_id,i.sender_id,i.purpose,i.state
FROM invitations i WHERE i.token_hash=$1 FOR SHARE OF i;
