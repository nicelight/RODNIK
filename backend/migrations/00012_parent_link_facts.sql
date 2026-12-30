-- +goose Up
ALTER TABLE parent_links
    ADD COLUMN certainty text NOT NULL DEFAULT 'confirmed'
        CONSTRAINT parent_links_certainty_check CHECK (certainty IN ('confirmed','unconfirmed')),
    ADD COLUMN role text NOT NULL DEFAULT 'primary'
        CONSTRAINT parent_links_role_check CHECK (role = 'primary');

-- Reverse lookup for parents of one selected child. The existing PK covers children by parent.
CREATE INDEX parent_links_by_child ON parent_links(tree_id,child_id,parent_id);
