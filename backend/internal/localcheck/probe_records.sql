-- name: InsertRecord :one
INSERT INTO probe_records (value) VALUES ($1) RETURNING id, value;

-- name: FindRecord :one
SELECT id, value FROM probe_records WHERE id = $1;
