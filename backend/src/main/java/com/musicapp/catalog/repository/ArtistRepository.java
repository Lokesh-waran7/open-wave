package com.musicapp.catalog.repository;

import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.CatalogSource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface ArtistRepository extends JpaRepository<Artist, UUID> {

    Optional<Artist> findBySourceAndExternalId(CatalogSource source, String externalId);

    @Query("""
            SELECT a FROM Artist a
            WHERE LOWER(a.name) LIKE LOWER(CONCAT('%', :query, '%'))
            ORDER BY a.name ASC
            """)
    Page<Artist> searchByName(@Param("query") String query, Pageable pageable);
}
