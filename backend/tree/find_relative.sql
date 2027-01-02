-- name: MatchingCards :many
SELECT c.id, c.person_id, c.name, to_json(c.variants) AS variants, c.revision, c.portrait_manual,c.portrait_material_id,c.thumbnail_key
FROM cards c
WHERE c.tree_id = sqlc.arg(tree_id) AND EXISTS (
    SELECT 1 FROM unnest(array_prepend(c.name, c.variants)) AS names(spelling)
    WHERE strpos(lower(spelling), lower(sqlc.arg(needle)::text)) > 0
)
ORDER BY c.id;
