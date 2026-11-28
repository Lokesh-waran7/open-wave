package com.musicapp.catalog.repository;

import com.musicapp.catalog.model.Album;
import com.musicapp.catalog.model.CatalogSource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface AlbumRepository extends JpaRepository<Album, UUID> {

    Optional<Album> findBySourceAndExternalId(CatalogSource source, String externalId);

    @EntityGraph(attributePaths = {"artist"})
    Optional<Album> findWithArtistById(UUID id);

    @EntityGraph(attributePaths = {"artist"})
    Page<Album> findByArtistIdOrderByReleaseDateDesc(UUID artistId, Pageable pageable);

    @EntityGraph(attributePaths = {"artist"})
    @Query("""
            SELECT al FROM Album al
            WHERE LOWER(al.title) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(al.artist.name) LIKE LOWER(CONCAT('%', :query, '%'))
            ORDER BY al.createdAt DESC
            """)
    Page<Album> searchByTitleOrArtist(@Param("query") String query, Pageable pageable);
}
