-- +goose Up
ALTER TABLE cards ALTER COLUMN birth_date TYPE jsonb USING CASE WHEN birth_date IS NULL THEN NULL
    ELSE jsonb_build_object('precision', 'day', 'value', to_char(birth_date, 'YYYY-MM-DD')) END;
ALTER TABLE cards ADD COLUMN profile_details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(profile_details)='object');

CREATE TABLE card_change_history (
    card_id text NOT NULL REFERENCES cards,
    revision integer NOT NULL,
    field_id text NOT NULL,
    author_id text NOT NULL REFERENCES people,
    changed_at timestamptz NOT NULL DEFAULT now(),
    old_value jsonb NOT NULL,
    new_value jsonb NOT NULL,
    PRIMARY KEY (card_id, revision, field_id)
);
INSERT INTO card_change_history(card_id,revision,field_id,author_id,changed_at,old_value,new_value)
SELECT card_id,revision,'name',author_id,changed_at,to_jsonb(old_name),to_jsonb(new_name)
FROM card_name_history
UNION ALL
SELECT card_id,revision,'variants',author_id,changed_at,to_jsonb(old_variants),to_jsonb(new_variants)
FROM card_name_history;
-- Both historical values are retained exactly, including unchanged fields in a historical record.
DROP TABLE card_name_history;
