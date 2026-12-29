-- +goose Up
ALTER TABLE telegram_attempts ADD COLUMN verified_username text,
    ADD COLUMN username_claim_present boolean NOT NULL DEFAULT false;
ALTER TABLE accounts ADD COLUMN telegram_username text;
