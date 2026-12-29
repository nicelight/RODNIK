-- name: LockInvitationCardFacts :one
SELECT person_id,birth_date FROM cards
WHERE tree_id=$1 AND id=$2 FOR UPDATE;
