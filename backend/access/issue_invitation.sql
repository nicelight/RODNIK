-- name: InvitationCardOccupied :one
SELECT EXISTS (SELECT 1 FROM tree_bindings WHERE tree_id=$1 AND person_id=$2);

-- name: InsertInvitation :one
INSERT INTO invitations(purpose,tree_id,card_id,person_id,sender_id,token_hash)
VALUES ('tree',$1,$2,$3,$4,$5) RETURNING id;
