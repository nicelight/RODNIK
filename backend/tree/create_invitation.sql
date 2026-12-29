-- name: InvitationCard :one
SELECT person_id FROM cards WHERE tree_id=$1 AND id=$2 FOR UPDATE;
