ALTER TABLE tracks
    ADD COLUMN IF NOT EXISTS language VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_tracks_status_language
    ON tracks (status, language);
