-- +goose Up
ALTER TABLE cards ADD COLUMN birth_date date;

CREATE TABLE card_name_history (
    card_id text NOT NULL REFERENCES cards,
    revision integer NOT NULL,
    author_id text NOT NULL REFERENCES people,
    changed_at timestamptz NOT NULL DEFAULT now(),
    old_name text NOT NULL,
    new_name text NOT NULL,
    old_variants text[] NOT NULL,
    new_variants text[] NOT NULL,
    PRIMARY KEY (card_id, revision)
);
