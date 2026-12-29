-- +goose Up
CREATE TABLE probe_records (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    value text NOT NULL CHECK (value <> '')
);
