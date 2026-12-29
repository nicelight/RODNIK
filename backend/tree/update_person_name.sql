-- name: LockNameCard :one
SELECT person_id, birth_date, revision FROM cards WHERE tree_id=$1 AND id=$2 FOR UPDATE;

-- name: ApplyPersonName :one
WITH previous AS (
    SELECT id, name, variants FROM cards WHERE cards.id=sqlc.arg(card_id)
), updated AS (
    UPDATE cards SET revision=cards.revision+1,
        name=coalesce(sqlc.narg(new_name)::text, cards.name),
        variants=CASE WHEN NOT sqlc.arg(change_variants)::boolean THEN cards.variants
            ELSE ARRAY(SELECT jsonb_array_elements_text(sqlc.arg(new_variants)::jsonb)) END
    WHERE cards.id=sqlc.arg(card_id)
    RETURNING cards.id, cards.revision, cards.name, cards.variants
)
INSERT INTO card_name_history (card_id, revision, author_id, old_name, new_name, old_variants, new_variants)
SELECT u.id, u.revision, sqlc.arg(author_id)::text, p.name, u.name, p.variants, u.variants
FROM updated u JOIN previous p USING(id)
RETURNING revision;
