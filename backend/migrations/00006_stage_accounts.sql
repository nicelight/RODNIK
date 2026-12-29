-- +goose Up
ALTER TABLE accounts
    ALTER COLUMN telegram_id DROP NOT NULL,
    ADD COLUMN stage_key integer UNIQUE,
    ADD COLUMN stage_login_hash bytea UNIQUE,
    ADD CONSTRAINT one_identity CHECK (
        (telegram_id IS NOT NULL AND stage_key IS NULL AND stage_login_hash IS NULL)
        OR (telegram_id IS NULL AND stage_key IS NOT NULL AND stage_login_hash IS NOT NULL)
    );
