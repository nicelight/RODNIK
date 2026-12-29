-- +goose Up
CREATE TABLE telegram_attempts (
    attempt_hash bytea PRIMARY KEY,
    nonce text NOT NULL,
    expires_at timestamptz NOT NULL,
    verified_id bigint CHECK (verified_id > 0)
);

-- At this stage every account has exactly one permanent Telegram binding.
CREATE TABLE accounts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    telegram_id bigint NOT NULL UNIQUE CHECK (telegram_id > 0)
);

CREATE TABLE account_devices (
    account_id bigint NOT NULL REFERENCES accounts,
    channel text NOT NULL,
    device_hash bytea NOT NULL,
    first_login timestamptz NOT NULL,
    PRIMARY KEY(account_id, channel, device_hash)
);

CREATE TABLE account_sessions (
    session_hash bytea PRIMARY KEY,
    account_id bigint NOT NULL,
    channel text NOT NULL,
    device_hash bytea NOT NULL,
    signed_in_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    FOREIGN KEY(account_id, channel, device_hash) REFERENCES account_devices
);
