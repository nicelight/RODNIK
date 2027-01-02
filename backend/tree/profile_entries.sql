-- name: ProfileEntries :many
SELECT id, section, position, payload FROM card_profile_entries
WHERE card_id=$1 ORDER BY section, position, id;

-- name: InsertProfileEntry :one
INSERT INTO card_profile_entries(card_id,section,position,payload)
VALUES ($1,$2,$3,$4) RETURNING id;

-- name: UpdateProfileEntry :exec
UPDATE card_profile_entries SET position=sqlc.arg(position),payload=sqlc.arg(payload)
WHERE card_id=sqlc.arg(card_id) AND section=sqlc.arg(section) AND id=sqlc.arg(id);

-- name: RemoveProfileEntry :exec
DELETE FROM card_profile_entries WHERE card_id=$1 AND section=$2 AND id=$3;
