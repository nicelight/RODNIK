-- +goose Up
ALTER TABLE cards
    ADD COLUMN gender text CHECK (gender IN ('female','male')),
    ADD COLUMN thumbnail_key text CHECK (thumbnail_key <> '');
