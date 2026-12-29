-- name: CreateStageFamily :execrows
INSERT INTO family_trees(id) VALUES ($1) ON CONFLICT DO NOTHING;

-- name: CreateStagePerson :exec
INSERT INTO people(id) VALUES ($1);
