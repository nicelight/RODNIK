-- name: EnsureParentLink :exec
INSERT INTO parent_links(tree_id, parent_id, child_id)
VALUES ($1, $2, $3)
ON CONFLICT (tree_id, parent_id, child_id) DO NOTHING;
