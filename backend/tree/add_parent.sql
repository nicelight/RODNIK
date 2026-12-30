-- name: CreateParentLink :exec
INSERT INTO parent_links(tree_id, parent_id, child_id) VALUES ($1, $2, $3);

-- name: CreateRelativeCard :one
INSERT INTO cards(tree_id, person_id, name, variants, gender)
VALUES ($1, $2, $3, ARRAY(SELECT jsonb_array_elements_text(sqlc.arg(variants)::jsonb)), sqlc.narg(gender))
RETURNING id;

-- name: CreateParentLinkWithFacts :exec
INSERT INTO parent_links(tree_id,parent_id,child_id,certainty,role)
VALUES ($1,$2,$3,$4,$5);
