package com.musicapp.catalog.repository;

import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.ContentType;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TrackRepository extends JpaRepository<Track, UUID> {

    Optional<Track> findBySourceAndExternalId(CatalogSource source, String externalId);

    @EntityGraph(attributePaths = {"artist", "album"})
    Optional<Track> findByIdAndStatus(UUID id, TrackStatus status);

    @EntityGraph(attributePaths = {"artist", "album"})
    List<Track> findByIdInAndStatus(Collection<UUID> ids, TrackStatus status);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByStatusOrderByCreatedAtDesc(TrackStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByStatusAndContentTypeOrderByCreatedAtDesc(
            TrackStatus status, ContentType contentType, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByStatusAndGenreIgnoreCaseOrderByCreatedAtDesc(TrackStatus status, String genre, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByStatusAndContentTypeAndGenreIgnoreCaseOrderByCreatedAtDesc(
            TrackStatus status, ContentType contentType, String genre, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByStatusAndLanguageIgnoreCaseOrderByCreatedAtDesc(TrackStatus status, String language, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByStatusAndContentTypeAndLanguageIgnoreCaseOrderByCreatedAtDesc(
            TrackStatus status, ContentType contentType, String language, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByStatusAndGenreIgnoreCaseAndLanguageIgnoreCaseOrderByCreatedAtDesc(
            TrackStatus status, String genre, String language, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByStatusAndContentTypeAndGenreIgnoreCaseAndLanguageIgnoreCaseOrderByCreatedAtDesc(
            TrackStatus status, ContentType contentType, String genre, String language, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByArtistIdAndStatusOrderByCreatedAtDesc(UUID artistId, TrackStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"artist", "album"})
    Page<Track> findByAlbumIdAndStatusOrderByCreatedAtAsc(UUID albumId, TrackStatus status, Pageable pageable);

    @Query("SELECT DISTINCT t.genre FROM Track t WHERE t.status = :status AND t.genre IS NOT NULL ORDER BY t.genre ASC")
    List<String> findDistinctGenres(@Param("status") TrackStatus status);

    @Query("SELECT t.genre, COUNT(t) FROM Track t WHERE t.status = :status AND t.contentType = :contentType AND t.genre IS NOT NULL AND TRIM(t.genre) <> '' GROUP BY t.genre")
    List<Object[]> findGenreCounts(@Param("status") TrackStatus status, @Param("contentType") ContentType contentType);

    @Query(
            value = """
                    SELECT t.* FROM tracks t
                    JOIN artists ar ON ar.id = t.artist_id
                    LEFT JOIN albums al ON al.id = t.album_id
                    WHERE t.status = 'ACTIVE'
                      AND (:language = '' OR LOWER(COALESCE(t.language, '')) = LOWER(:language))
                      AND (:contentType = '' OR t.content_type = :contentType)
                      AND (
                        to_tsvector('simple', t.title || ' ' || ar.name || ' ' || COALESCE(al.title, '') || ' ' || COALESCE(t.genre, '') || ' ' || COALESCE(t.language, ''))
                          @@ plainto_tsquery('simple', :query)
                        OR t.title % :query
                        OR ar.name % :query
                        OR COALESCE(al.title, '') % :query
                        OR t.title ILIKE CONCAT('%', :query, '%')
                        OR ar.name ILIKE CONCAT('%', :query, '%')
                        OR COALESCE(t.genre, '') ILIKE CONCAT('%', :query, '%')
                        OR COALESCE(t.language, '') ILIKE CONCAT('%', :query, '%')
                      )
                    ORDER BY
                      GREATEST(
                        similarity(t.title, :query),
                        similarity(ar.name, :query),
                        similarity(COALESCE(al.title, ''), :query)
                      ) DESC,
                      t.created_at DESC
                    """,
            countQuery = """
                    SELECT COUNT(*) FROM tracks t
                    JOIN artists ar ON ar.id = t.artist_id
                    LEFT JOIN albums al ON al.id = t.album_id
                    WHERE t.status = 'ACTIVE'
                      AND (:language = '' OR LOWER(COALESCE(t.language, '')) = LOWER(:language))
                      AND (:contentType = '' OR t.content_type = :contentType)
                      AND (
                        to_tsvector('simple', t.title || ' ' || ar.name || ' ' || COALESCE(al.title, '') || ' ' || COALESCE(t.genre, '') || ' ' || COALESCE(t.language, ''))
                          @@ plainto_tsquery('simple', :query)
                        OR t.title % :query
                        OR ar.name % :query
                        OR COALESCE(al.title, '') % :query
                        OR t.title ILIKE CONCAT('%', :query, '%')
                        OR ar.name ILIKE CONCAT('%', :query, '%')
                        OR COALESCE(t.genre, '') ILIKE CONCAT('%', :query, '%')
                        OR COALESCE(t.language, '') ILIKE CONCAT('%', :query, '%')
                      )
                    """,
            nativeQuery = true
    )
    Page<Track> searchFullText(
            @Param("query") String query,
            @Param("language") String language,
            @Param("contentType") String contentType,
            Pageable pageable);

    default Page<Track> searchFullText(String query, Pageable pageable) {
        return searchFullText(query, "", "", pageable);
    }
}
