-- name: LockMarriageTree :one
SELECT id FROM family_trees WHERE id=$1 FOR UPDATE;

-- name: ActiveMarriage :one
SELECT id,first_id,second_id,active FROM marriages
WHERE tree_id=sqlc.arg(tree_id) AND active
  AND LEAST(first_id,second_id)=LEAST(sqlc.arg(first_id)::text,sqlc.arg(second_id)::text)
  AND GREATEST(first_id,second_id)=GREATEST(sqlc.arg(first_id)::text,sqlc.arg(second_id)::text)
ORDER BY id LIMIT 1;

-- name: InsertMarriage :one
INSERT INTO marriages(tree_id,first_id,second_id,active)
VALUES ($1,$2,$3,true) RETURNING id,first_id,second_id,active;

-- name: ReadMarriage :one
SELECT id,first_id,second_id,active FROM marriages WHERE tree_id=$1 AND id=$2;

-- name: MarkMarriageInactive :one
UPDATE marriages SET active=false WHERE tree_id=$1 AND id=$2
RETURNING id,first_id,second_id,active;
