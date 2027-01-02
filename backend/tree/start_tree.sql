-- name: CreateTree :one
INSERT INTO family_trees DEFAULT VALUES RETURNING id;

-- name: CreatePerson :one
INSERT INTO people DEFAULT VALUES RETURNING id;

-- name: CreateCard :one
INSERT INTO cards(tree_id,person_id,name) VALUES ($1,$2,$3) RETURNING id;

-- name: FamilyCards :many
SELECT id, person_id, name, to_json(variants) AS variants, revision, portrait_manual,portrait_material_id,thumbnail_key FROM cards WHERE tree_id=$1 ORDER BY id;

-- name: FamilyLinks :many
SELECT parent_id, child_id, certainty, role FROM parent_links WHERE tree_id=$1 ORDER BY parent_id,child_id;

-- name: FamilyMarriages :many
SELECT id, first_id, second_id, active FROM marriages WHERE tree_id=$1 ORDER BY id;

-- name: OwnerCard :one
SELECT id FROM cards WHERE tree_id=$1 AND person_id=$2;

-- name: KinshipPeople :many
SELECT person_id, name, gender FROM cards WHERE tree_id=$1 ORDER BY person_id;
