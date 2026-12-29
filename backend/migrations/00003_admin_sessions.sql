-- +goose Up
CREATE TABLE admin_sessions (
    session_hash bytea PRIMARY KEY,
    device_hash bytea NOT NULL,
    signed_in_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
);
