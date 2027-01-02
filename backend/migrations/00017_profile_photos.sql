-- +goose Up
CREATE TABLE profile_photo_uploads (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tree_id text NOT NULL REFERENCES family_trees,
    card_id text NOT NULL REFERENCES cards,
    author_person_id text NOT NULL REFERENCES people,
    purpose text NOT NULL CHECK (purpose IN ('privateProfilePhoto', 'profilePortrait')),
    upload_id text NOT NULL CHECK (upload_id <> ''),
    grant_session_hash bytea NOT NULL,
    object_key text NOT NULL UNIQUE DEFAULT ('profile-originals/' || gen_random_uuid()::text),
    thumbnail_key text NOT NULL UNIQUE DEFAULT ('profile-thumbnails/' || gen_random_uuid()::text || '.jpg'),
    size_bytes bigint NOT NULL CHECK(size_bytes > 0),
    sha256 bytea NOT NULL CHECK(octet_length(sha256)=32),
    content_type text NOT NULL CHECK(content_type IN ('image/jpeg','image/png','image/gif')),
    write_until timestamptz NOT NULL,
    state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','ready','cancelled')),
    next_check_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(author_person_id,purpose,upload_id),
    FOREIGN KEY(tree_id,author_person_id) REFERENCES cards(tree_id,person_id)
);
CREATE INDEX profile_photos_by_card ON profile_photo_uploads(tree_id,card_id,purpose,state);
CREATE INDEX profile_photo_work ON profile_photo_uploads(next_check_at) WHERE state <> 'ready';

-- +goose Down
DROP TABLE profile_photo_uploads;
