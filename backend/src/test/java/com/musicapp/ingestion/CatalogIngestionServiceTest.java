package com.musicapp.ingestion;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.repository.AlbumRepository;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CatalogIngestionServiceTest {

    @Mock
    private ArtistRepository artistRepository;
    @Mock
    private AlbumRepository albumRepository;
    @Mock
    private TrackRepository trackRepository;

    private CatalogIngestionService ingestionService;

    @BeforeEach
    void setUp() {
        ingestionService = new CatalogIngestionService(List.of(), artistRepository, albumRepository, trackRepository);
    }

    @Test
    void saveAllDeduplicated_skipsExistingTracksAndSavesNewOnes() {
        IngestedTrackData existing = sampleData("ext-1");
        IngestedTrackData fresh = sampleData("ext-2");

        when(trackRepository.findBySourceAndExternalId(CatalogSource.JAMENDO, "ext-1"))
                .thenReturn(Optional.of(new Track()));
        when(trackRepository.findBySourceAndExternalId(CatalogSource.JAMENDO, "ext-2"))
                .thenReturn(Optional.empty());

        Artist savedArtist = new Artist();
        savedArtist.setId(UUID.randomUUID());
        savedArtist.setName("CC Artist");
        when(artistRepository.findBySourceAndExternalId(CatalogSource.JAMENDO, "art-1"))
                .thenReturn(Optional.of(savedArtist));
        when(albumRepository.findBySourceAndExternalId(CatalogSource.JAMENDO, "alb-1"))
                .thenReturn(Optional.empty());
        when(albumRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(trackRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        int saved = ingestionService.saveAllDeduplicated(List.of(existing, fresh));

        assertThat(saved).isEqualTo(1);
        verify(trackRepository, times(1)).save(any(Track.class));
    }

    @Test
    void jamendoImporter_mapsLicenseAndSkipsTracksWithoutLicenseUrl() throws Exception {
        JamendoImporter importer = new JamendoImporter(RestClient.builder(), true, "test-id", "https://api.jamendo.com/v3.0", 50);
        ObjectMapper mapper = new ObjectMapper();

        var validNode = mapper.readTree("""
                {
                  "id": "101",
                  "name": "Solar Wind",
                  "duration": 200,
                  "audio": "https://cdn.jamendo.com/101.mp3",
                  "license_ccurl": "http://creativecommons.org/licenses/by-nc-sa/3.0/",
                  "artist_id": "201",
                  "artist_name": "Indie Producer",
                  "audiodownload_allowed": true
                }
                """);

        var missingLicenseNode = mapper.readTree("""
                {
                  "id": "102",
                  "name": "No License",
                  "duration": 180,
                  "audio": "https://cdn.jamendo.com/102.mp3",
                  "artist_id": "201",
                  "artist_name": "Indie Producer"
                }
                """);

        IngestedTrackData mapped = importer.mapTrack(validNode);
        assertThat(mapped).isNotNull();
        assertThat(mapped.licenseType()).isEqualTo("CC BY-NC-SA");
        assertThat(mapped.downloadAllowed()).isTrue();
        assertThat(importer.mapTrack(missingLicenseNode)).isNull();
        assertThat(JamendoImporter.inferCreativeCommonsLabel("https://example.com/custom")).isEqualTo("License");
        assertThat(JamendoImporter.inferCreativeCommonsLabel("https://creativecommons.org/publicdomain/zero/1.0/")).isEqualTo("CC0");
    }

    @Test
    void ingestAll_runsEnabledImportersSkipsDisabledAndDeduplicatesPerSource() {
        CatalogSourceImporter disabledAudius = mock(CatalogSourceImporter.class);
        when(disabledAudius.isEnabled()).thenReturn(false);

        CatalogSourceImporter jamendo = mock(CatalogSourceImporter.class);
        when(jamendo.isEnabled()).thenReturn(true);
        when(jamendo.getSource()).thenReturn(CatalogSource.JAMENDO);
        when(jamendo.fetchTracks(50)).thenReturn(List.of(sampleData("shared-ext")));

        CatalogSourceImporter internetArchive = mock(CatalogSourceImporter.class);
        when(internetArchive.isEnabled()).thenReturn(true);
        when(internetArchive.getSource()).thenReturn(CatalogSource.INTERNET_ARCHIVE);
        when(internetArchive.fetchTracks(50)).thenReturn(List.of(
                new IngestedTrackData(
                        CatalogSource.INTERNET_ARCHIVE,
                        "shared-ext",
                        "IA Track",
                        180,
                        "Tamil",
                        "https://archive.org/download/item/song.mp3",
                        128,
                        "Public Domain",
                        "https://creativecommons.org/publicdomain/mark/1.0/",
                        true,
                        "ia:artist",
                        "IA Artist",
                        null,
                        "item",
                        "IA Album",
                        null,
                        null
                )
        ));

        when(trackRepository.findBySourceAndExternalId(CatalogSource.JAMENDO, "shared-ext")).thenReturn(Optional.empty());
        when(trackRepository.findBySourceAndExternalId(CatalogSource.INTERNET_ARCHIVE, "shared-ext")).thenReturn(Optional.empty());
        when(artistRepository.findBySourceAndExternalId(any(), any())).thenReturn(Optional.empty());
        when(albumRepository.findBySourceAndExternalId(any(), any())).thenReturn(Optional.empty());
        when(artistRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(albumRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(trackRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        CatalogIngestionService service = new CatalogIngestionService(
                List.of(disabledAudius, jamendo, internetArchive),
                artistRepository,
                albumRepository,
                trackRepository
        );

        int saved = service.ingestAll(50);

        assertThat(saved).isEqualTo(2);
        verify(disabledAudius, never()).fetchTracks(anyInt());
        verify(jamendo).fetchTracks(50);
        verify(internetArchive).fetchTracks(50);
        verify(trackRepository, times(2)).save(any(Track.class));
    }

    private IngestedTrackData sampleData(String externalId) {
        return new IngestedTrackData(
                CatalogSource.JAMENDO,
                externalId,
                "Track " + externalId,
                190,
                "ambient",
                "https://cdn.example.com/" + externalId + ".mp3",
                192,
                "CC BY",
                "https://creativecommons.org/licenses/by/4.0/",
                true,
                "art-1",
                "CC Artist",
                null,
                "alb-1",
                "Open Album",
                null,
                LocalDate.of(2025, 1, 1)
        );
    }
}
