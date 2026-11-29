ALTER TABLE tracks
    ADD COLUMN IF NOT EXISTS content_type VARCHAR(32) NOT NULL DEFAULT 'MUSIC';

CREATE INDEX IF NOT EXISTS idx_tracks_status_content_type ON tracks (status, content_type);

UPDATE tracks t
SET content_type = 'SPOKEN_WORD'
WHERE t.status = 'ACTIVE'
  AND (
    t.title ILIKE '%librivox%'
    OR t.title ILIKE '%audiobook%'
    OR t.title ILIKE '%sermon%'
    OR t.title ILIKE '%lecture%'
    OR t.title ILIKE '%bayan%'
    OR t.title ILIKE '%discourse%'
    OR COALESCE(t.genre, '') ILIKE '%librivox%'
    OR COALESCE(t.genre, '') ILIKE '%audiobook%'
    OR COALESCE(t.genre, '') ILIKE '%sermon%'
    OR COALESCE(t.genre, '') ILIKE '%lecture%'
    OR COALESCE(t.genre, '') ILIKE '%spoken%'
    OR EXISTS (
      SELECT 1 FROM albums al
      WHERE al.id = t.album_id
        AND (
          al.title ILIKE '%librivox%'
          OR al.title ILIKE '%audiobook%'
          OR al.title ILIKE '%sermon%'
          OR al.title ILIKE '%lecture%'
          OR al.title ILIKE '%bayan%'
        )
    )
  );

UPDATE tracks t
SET language = 'Tamil'
WHERE t.language IS NULL
  AND (
    COALESCE(t.genre, '') ILIKE '%tamil%'
    OR COALESCE(t.genre, '') ILIKE '%carnatic%'
    OR COALESCE(t.genre, '') ILIKE '%kollywood%'
    OR t.title ILIKE '%tamil%'
    OR t.title ILIKE '%carnatic%'
    OR t.title ILIKE '%kollywood%'
    OR EXISTS (
      SELECT 1 FROM albums al
      WHERE al.id = t.album_id
        AND (al.title ILIKE '%tamil%' OR al.title ILIKE '%carnatic%' OR al.title ILIKE '%kollywood%')
    )
  );

UPDATE tracks t
SET language = 'Hindi'
WHERE t.language IS NULL
  AND (
    COALESCE(t.genre, '') ILIKE '%hindi%'
    OR COALESCE(t.genre, '') ILIKE '%bollywood%'
    OR COALESCE(t.genre, '') ILIKE '%hindustani%'
    OR COALESCE(t.genre, '') ILIKE '%bhajan%'
    OR t.title ILIKE '%hindi%'
    OR t.title ILIKE '%bollywood%'
    OR t.title ILIKE '%bhajan%'
  );

UPDATE tracks t
SET language = 'Punjabi'
WHERE t.language IS NULL
  AND (COALESCE(t.genre, '') ILIKE '%punjabi%' OR COALESCE(t.genre, '') ILIKE '%bhangra%' OR t.title ILIKE '%punjabi%' OR t.title ILIKE '%bhangra%');

UPDATE tracks t
SET language = 'Sanskrit'
WHERE t.language IS NULL
  AND (COALESCE(t.genre, '') ILIKE '%sanskrit%' OR t.title ILIKE '%sanskrit%' OR t.title ILIKE '%stotram%');

UPDATE tracks t
SET language = 'English'
WHERE t.language IS NULL
  AND (
    COALESCE(t.genre, '') ILIKE '%english%'
    OR t.title ILIKE '%librivox%'
    OR EXISTS (SELECT 1 FROM albums al WHERE al.id = t.album_id AND al.title ILIKE '%librivox%')
  );
