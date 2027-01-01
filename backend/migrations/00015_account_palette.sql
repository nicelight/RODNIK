-- +goose Up
ALTER TABLE accounts ADD COLUMN palette text NOT NULL DEFAULT 'honey'
    CHECK (palette IN ('honey', 'spring', 'leaf'));
