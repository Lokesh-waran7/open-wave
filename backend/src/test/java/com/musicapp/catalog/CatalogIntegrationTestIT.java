package com.musicapp.catalog;

import com.musicapp.catalog.dto.SearchResponse;
import com.musicapp.catalog.model.*;
import com.musicapp.catalog.repository.AlbumRepository;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.catalog.service.CatalogService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.dao.DataIntegrityViolationException;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Testcontainers
class CatalogIntegrationTestIT {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private ArtistRepository artistRepository;

    @Autowired
    private AlbumRepository albumRepository;

    @Autowired
    private TrackRepository trackRepository;

    @Autowired
    private CatalogService catalogService;

    @Test
    void fullTextAndTrigramSearch_andUniqueConstraintWorkAgainstPostgres() {
        Artist artist = new Artist();
        artist.setName("Aurora Collective");
        artist.setSource(CatalogSource.JAMENDO);
        artist.setExternalId("it-artist-1");
        artist = artistRepository.save(artist);

        Album album = new Album();
        album.setArtist(artist);
        album.setTitle("Northern Echoes");
        album.setSource(CatalogSource.JAMENDO);
        album.setExternalId("it-album-1");
        album = albumRepository.save(album);

        Track track = new Track();
        track.setTitle("Midnight Glacier");
        track.setArtist(artist);
        track.setAlbum(album);
        track.setDurationSec(240);
        track.setGenre("ambient");
        track.setStreamUrl("https://cdn.example.com/glacier.mp3");
        track.setLicenseType("CC BY");
        track.setLicenseUrl("https://creativecommons.org/licenses/by/4.0/");
        track.setSource(CatalogSource.JAMENDO);
        track.setExternalId("it-track-1");
        trackRepository.save(track);

        SearchResponse response = catalogService.search("Glacier", 0, 10);
        assertThat(response.tracks().items()).hasSize(1);
        assertThat(response.tracks().items().get(0).title()).isEqualTo("Midnight Glacier");

        Track duplicate = new Track();
        duplicate.setTitle("Duplicate");
        duplicate.setArtist(artist);
        duplicate.setDurationSec(100);
        duplicate.setLicenseType("CC BY");
        duplicate.setLicenseUrl("https://creativecommons.org/licenses/by/4.0/");
        duplicate.setSource(CatalogSource.JAMENDO);
        duplicate.setExternalId("it-track-1");

        assertThatThrownBy(() -> trackRepository.saveAndFlush(duplicate))
                .isInstanceOf(DataIntegrityViolationException.class);
    }
}
