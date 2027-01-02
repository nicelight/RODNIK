-- name: InvitationPersonFacts :one
SELECT name, gender, portrait_manual, thumbnail_key FROM cards WHERE tree_id=$1 AND person_id=$2;
