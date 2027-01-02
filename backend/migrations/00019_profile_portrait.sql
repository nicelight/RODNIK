-- +goose Up
ALTER TABLE profile_photo_uploads ADD COLUMN requested_revision integer CHECK(requested_revision>0),
    ADD COLUMN applied_revision integer CHECK(applied_revision>0);
ALTER TABLE profile_photo_uploads ADD CONSTRAINT portrait_revision_purpose CHECK (
  (purpose='privateProfilePhoto' AND requested_revision IS NULL AND applied_revision IS NULL) OR
  (purpose='profilePortrait' AND requested_revision IS NOT NULL AND ((state='ready' AND applied_revision IS NOT NULL AND applied_revision=requested_revision+1) OR (state<>'ready' AND applied_revision IS NULL)))
);
ALTER TABLE cards ADD COLUMN portrait_manual boolean NOT NULL DEFAULT false,
    ADD COLUMN portrait_material_id text REFERENCES profile_photo_uploads(id);
-- Before this migration, thumbnail_key exists only as a stored manual
-- invitation thumbnail; no event-source selection is implemented.
UPDATE cards SET portrait_manual=true WHERE thumbnail_key IS NOT NULL;
ALTER TABLE cards ADD CONSTRAINT portrait_binding CHECK(portrait_material_id IS NULL OR (portrait_manual AND thumbnail_key IS NOT NULL));
-- +goose Down
ALTER TABLE cards DROP CONSTRAINT portrait_binding, DROP COLUMN portrait_material_id, DROP COLUMN portrait_manual;
ALTER TABLE profile_photo_uploads DROP CONSTRAINT portrait_revision_purpose, DROP COLUMN applied_revision, DROP COLUMN requested_revision;
