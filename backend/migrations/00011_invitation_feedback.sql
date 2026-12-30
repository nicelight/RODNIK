-- +goose Up
ALTER TABLE invitation_issues
    ADD COLUMN feedback_phone text,
    ADD COLUMN feedback_message text,
    ADD CONSTRAINT invitation_feedback_pair CHECK (
        (feedback_phone IS NULL AND feedback_message IS NULL)
        OR (feedback_phone IS NOT NULL AND feedback_message IS NOT NULL
            AND feedback_key_hash IS NOT NULL
            AND char_length(feedback_phone) BETWEEN 1 AND 64
            AND char_length(feedback_message) BETWEEN 1 AND 4000)
    );
