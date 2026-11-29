package com.musicapp.catalog.service;

import com.musicapp.catalog.dto.HomeResponse;
import com.musicapp.catalog.dto.TrackDto;
import com.musicapp.catalog.model.*;
import com.musicapp.catalog.repository.AlbumRepository;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.common.exception.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CatalogServiceTest {

    @Mock
    private TrackRepository trackRepository;
    @Mock
    private ArtistRepository artistRepository;
    @Mock
    private AlbumRepository albumRepository;

    private CatalogService catalogService;

    @BeforeEach
    void setUp() {
        catalogService = new CatalogService(trackRepository, artistRepository, albumRepository);
    }

    @Test
    void getTrack_returnsTrackDtoWithLicenseInfo() {
        UUID trackId = UUID.randomUUID();
        Track track = sampleTrack(trackId, "Open Sky", "CC BY", "https://creativecommons.org/licenses/by/4.0/");

        when(trackRepository.findByIdAndStatus(trackId, TrackStatus.ACTIVE)).thenReturn(Optional.of(track));

        TrackDto result = catalogService.getTrack(trackId);

        assertThat(result.id()).isEqualTo(trackId);
        assertThat(result.title()).isEqualTo("Open Sky");
        assertThat(result.licenseType()).isEqualTo("CC BY");
        assertThat(result.source()).isEqualTo(CatalogSource.JAMENDO);
    }

    @Test
    void getTrack_throwsNotFoundWhenMissing() {
        UUID trackId = UUID.randomUUID();
        when(trackRepository.findByIdAndStatus(trackId, TrackStatus.ACTIVE)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> catalogService.getTrack(trackId))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void getHome_returnsFeaturedTracksAlbumsAndGenres() {
        Track track = sampleTrack(UUID.randomUUID(), "Horizon", "CC BY-SA", "https://creativecommons.org/licenses/by-sa/4.0/");
        when(trackRepository.findByStatusAndContentTypeOrderByCreatedAtDesc(
                eq(TrackStatus.ACTIVE), eq(com.musicapp.catalog.model.ContentType.MUSIC), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(track)));
        when(albumRepository.findAll(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(trackRepository.findGenreCounts(TrackStatus.ACTIVE, com.musicapp.catalog.model.ContentType.MUSIC))
                .thenReturn(List.of(
                        new Object[]{"tamil", 10L},
                        new Object[]{"Tamil", 5L},
                        new Object[]{"ambient", 8L},
                        new Object[]{"intro", 20L},
                        new Object[]{"idm", 12L}
                ));
        when(trackRepository.findByStatusAndContentTypeAndLanguageIgnoreCaseOrderByCreatedAtDesc(
                eq(TrackStatus.ACTIVE), eq(com.musicapp.catalog.model.ContentType.MUSIC), eq("Tamil"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        HomeResponse home = catalogService.getHome(0, 10);

        assertThat(home.featuredTracks().items()).hasSize(1);
        assertThat(home.genres()).containsExactly("Tamil", "Ambient");
        assertThat(home.tamilTracks().items()).isEmpty();
    }

    @Test
    void listTracks_capsPageSizeAtFifty() {
        when(trackRepository.findByStatusAndContentTypeOrderByCreatedAtDesc(
                eq(TrackStatus.ACTIVE), eq(com.musicapp.catalog.model.ContentType.MUSIC), any(Pageable.class)))
                .thenAnswer(inv -> {
                    Pageable p = inv.getArgument(2);
                    assertThat(p.getPageSize()).isEqualTo(50);
                    return new PageImpl<Track>(List.of(), p, 0);
                });

        PagedResponse<TrackDto> response = catalogService.listTracks(null, 0, 500);
        assertThat(response.size()).isEqualTo(50);
    }

    @Test
    void search_rejectsBlankQuery() {
        assertThatThrownBy(() -> catalogService.search("   ", 0, 20))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private Track sampleTrack(UUID id, String title, String licenseType, String licenseUrl) {
        Artist artist = new Artist();
        artist.setId(UUID.randomUUID());
        artist.setName("Open Artist");
        artist.setSource(CatalogSource.JAMENDO);
        artist.setExternalId("artist-1");

        Track track = new Track();
        track.setId(id);
        track.setTitle(title);
        track.setArtist(artist);
        track.setDurationSec(185);
        track.setGenre("ambient");
        track.setStreamUrl("https://example.com/stream.mp3");
        track.setLicenseType(licenseType);
        track.setLicenseUrl(licenseUrl);
        track.setSource(CatalogSource.JAMENDO);
        track.setExternalId("track-1");
        track.setStatus(TrackStatus.ACTIVE);
        return track;
    }
}
