-- +goose Up
ALTER TABLE accounts ADD COLUMN last_heartbeat_at timestamptz;
CREATE INDEX accounts_last_heartbeat ON accounts(last_heartbeat_at);
