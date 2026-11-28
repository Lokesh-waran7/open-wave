-- Full-text search and typo-tolerant trigram indexes

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigram indexes for typo-tolerant ILIKE / similarity matching
CREATE INDEX idx_tracks_title_trgm ON tracks USING GIN (title gin_trgm_ops);
CREATE INDEX idx_artists_name_trgm ON artists USING GIN (name gin_trgm_ops);
CREATE INDEX idx_albums_title_trgm ON albums USING GIN (title gin_trgm_ops);

-- Full-text search indexes
CREATE INDEX idx_tracks_title_fts ON tracks USING GIN (to_tsvector('simple', title));
CREATE INDEX idx_artists_name_fts ON artists USING GIN (to_tsvector('simple', name));
CREATE INDEX idx_albums_title_fts ON albums USING GIN (to_tsvector('simple', title));
