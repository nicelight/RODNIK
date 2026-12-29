-- +goose Up
CREATE TABLE invitation_issues (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at timestamptz NOT NULL,
    step text NOT NULL CHECK (step IN ('issue','login','preview','close','revoke','accept')),
    reason text NOT NULL CHECK (reason IN ('invalid_request','no_session','forbidden','unknown_token','wrong_purpose','revoked','used','occupied','already_member','age_restricted','technical','client_network','cancelled','closed')),
    source text NOT NULL CHECK (source IN ('server','client')),
    account_id bigint REFERENCES accounts ON DELETE SET NULL,
    feedback_key_hash bytea UNIQUE CHECK (octet_length(feedback_key_hash)=32)
);
