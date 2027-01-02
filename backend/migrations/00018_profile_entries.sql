-- +goose Up
CREATE TABLE card_profile_entries (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    card_id text NOT NULL REFERENCES cards,
    section text NOT NULL CHECK (section IN ('education','work','residence','interests','socialLinks')),
    position integer NOT NULL CHECK (position >= 0),
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object')
);
CREATE INDEX card_profile_entries_card_order ON card_profile_entries(card_id, section, position);
