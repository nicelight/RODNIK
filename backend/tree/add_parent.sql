-- name: CreateParentLink :exec
INSERT INTO parent_links(tree_id, parent_id, child_id) VALUES ($1, $2, $3);

-- name: CreateRelativeCard :one
INSERT INTO cards(tree_id, person_id, name, variants)
VALUES ($1, $2, $3, ARRAY(SELECT jsonb_array_elements_text(sqlc.arg(variants)::jsonb)))
RETURNING id;
