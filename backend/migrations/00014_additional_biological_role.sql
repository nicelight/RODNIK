-- +goose Up
-- Existing primary edges and their confidence values stay intact.
ALTER TABLE parent_links DROP CONSTRAINT parent_links_role_check;
ALTER TABLE parent_links ADD CONSTRAINT parent_links_role_check
CHECK (role IN ('primary','additionalBiological'));
