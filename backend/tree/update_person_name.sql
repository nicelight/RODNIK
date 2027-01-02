-- name: LockNameCard :one
SELECT person_id, coalesce(birth_date, 'null'::jsonb)::jsonb AS birth_date, revision FROM cards WHERE tree_id=$1 AND id=$2 FOR UPDATE;

-- name: ApplyPersonProfile :exec
UPDATE cards SET revision=cards.revision+1,
    name=sqlc.arg(name),
    variants=ARRAY(SELECT jsonb_array_elements_text(sqlc.arg(variants)::jsonb)),
    gender=sqlc.narg(gender),
    birth_date=NULLIF(sqlc.arg(birth_date)::jsonb, 'null'::jsonb),
    profile_details=sqlc.arg(profile_details)::jsonb
WHERE cards.id=sqlc.arg(card_id);

-- name: RecordProfileChange :exec
INSERT INTO card_change_history(card_id,revision,field_id,author_id,old_value,new_value)
VALUES ($1,$2,$3,$4,$5,$6);
