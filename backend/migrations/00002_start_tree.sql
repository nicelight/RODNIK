-- +goose Up
CREATE TABLE family_trees (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text
);
CREATE TABLE people (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text
);
CREATE TABLE cards (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tree_id text NOT NULL REFERENCES family_trees,
    person_id text NOT NULL REFERENCES people,
    name text NOT NULL DEFAULT '',
    variants text[] NOT NULL DEFAULT '{}',
    revision integer NOT NULL DEFAULT 1,
    UNIQUE(tree_id, person_id)
);
CREATE TABLE parent_links (
    tree_id text NOT NULL,
    parent_id text NOT NULL,
    child_id text NOT NULL,
    PRIMARY KEY(tree_id, parent_id, child_id),
    FOREIGN KEY(tree_id, parent_id) REFERENCES cards(tree_id, person_id),
    FOREIGN KEY(tree_id, child_id) REFERENCES cards(tree_id, person_id),
    CHECK(parent_id <> child_id)
);
CREATE TABLE marriages (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tree_id text NOT NULL,
    first_id text NOT NULL,
    second_id text NOT NULL,
    active boolean NOT NULL,
    FOREIGN KEY(tree_id, first_id) REFERENCES cards(tree_id, person_id),
    FOREIGN KEY(tree_id, second_id) REFERENCES cards(tree_id, person_id),
    CHECK(first_id <> second_id)
);

-- Access owns membership and the separate binding to a person.
CREATE TABLE tree_memberships (
    account_id bigint NOT NULL REFERENCES accounts,
    tree_id text NOT NULL REFERENCES family_trees,
    PRIMARY KEY(account_id, tree_id)
);
CREATE TABLE tree_bindings (
    account_id bigint NOT NULL,
    tree_id text NOT NULL,
    person_id text NOT NULL,
    PRIMARY KEY(account_id, tree_id),
    UNIQUE(tree_id, person_id),
    FOREIGN KEY(account_id, tree_id) REFERENCES tree_memberships,
    FOREIGN KEY(tree_id, person_id) REFERENCES cards(tree_id, person_id)
);
