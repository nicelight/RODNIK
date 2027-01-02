-- name: PersonProfileCard :one
SELECT id, person_id, name, to_json(variants) AS variants, revision, portrait_manual,portrait_material_id,thumbnail_key, gender, coalesce(birth_date, 'null'::jsonb)::jsonb AS birth_date, profile_details
FROM cards
WHERE tree_id=$1 AND id=$2;
