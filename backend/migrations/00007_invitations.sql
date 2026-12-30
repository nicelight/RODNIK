-- +goose Up
CREATE TABLE invitations (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    purpose text NOT NULL CHECK (purpose IN ('tree', 'interview')),
    tree_id text NOT NULL,
    card_id text NOT NULL REFERENCES cards,
    person_id text NOT NULL,
    sender_id bigint NOT NULL REFERENCES accounts,
    token_hash bytea UNIQUE NOT NULL CHECK (octet_length(token_hash) = 32),
    state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'revoked', 'used')),
    FOREIGN KEY(tree_id, person_id) REFERENCES cards(tree_id, person_id)
);
