package com.musicapp.ingestion;

import com.musicapp.catalog.model.CatalogSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class InternetArchiveImporterTest {

    private MockRestServiceServer mockServer;
    private InternetArchiveImporter importer;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        mockServer = MockRestServiceServer.bindTo(builder).build();
        importer = new InternetArchiveImporter(builder, true, "https://archive.org", 60, 50, "OpenWave/1.0");
    }

    @Test
    void fetchTracks_acceptsValidPublicDomainAndCcLicensesWithUserAgentAndProperEncoding() {
        mockDiscoveryResponse("""
                {
                  "response": {
                    "docs": [
                      { "identifier": "tamil-pd-item", "title": "Carnatic Classic", "creator": "Vidwan", "language": "tam", "licenseurl": "http://creativecommons.org/publicdomain/mark/1.0/" },
                      { "identifier": "hindi-cc0-item", "title": "Hindi Folk", "creator": "Folk Artist", "language": "hin", "licenseurl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en" }
                    ]
                  }
                }
                """);

        mockMetadataResponse("tamil-pd-item", """
                {
                  "metadata": {
                    "identifier": "tamil-pd-item",
                    "title": "Carnatic Classic",
                    "creator": "Vidwan",
                    "language": "tam",
                    "licenseurl": "http://creativecommons.org/publicdomain/mark/1.0/"
                  },
                  "files": [
                    { "name": "audio/Raga #1 (Live).mp3", "format": "VBR MP3", "length": "03:45", "bitrate": "192" },
                    { "name": "cover.png", "format": "PNG", "size": "12000" }
                  ]
                }
                """);

        mockMetadataResponse("hindi-cc0-item", """
                {
                  "metadata": {
                    "identifier": "hindi-cc0-item",
                    "title": "Hindi Folk",
                    "creator": "Folk Artist",
                    "language": "hin",
                    "licenseurl": "https://creativecommons.org/publicdomain/zero/1.0/"
                  },
                  "files": [
                    { "name": "folk_song.mp3", "format": "MP3", "length": "125.4" }
                  ]
                }
                """);

        List<IngestedTrackData> tracks = importer.fetchTracks(60);

        assertThat(tracks).hasSize(2);

        IngestedTrackData pdTrack = tracks.get(0);
        assertThat(pdTrack.source()).isEqualTo(CatalogSource.INTERNET_ARCHIVE);
        assertThat(pdTrack.externalTrackId()).isEqualTo("tamil-pd-item:audio/Raga #1 (Live).mp3");
        assertThat(pdTrack.streamUrl()).isEqualTo("https://archive.org/download/tamil-pd-item/audio/Raga%20%231%20%28Live%29.mp3");
        assertThat(pdTrack.licenseType()).isEqualTo("Public Domain");
        assertThat(pdTrack.licenseUrl()).isEqualTo("https://creativecommons.org/publicdomain/mark/1.0/");
        assertThat(pdTrack.durationSec()).isEqualTo(225);
        assertThat(pdTrack.genre()).isEqualTo("Tamil");
        assertThat(pdTrack.albumCoverUrl()).isEqualTo("https://archive.org/download/tamil-pd-item/cover.png");

        IngestedTrackData cc0Track = tracks.get(1);
        assertThat(cc0Track.externalTrackId()).isEqualTo("hindi-cc0-item:folk_song.mp3");
        assertThat(cc0Track.albumCoverUrl()).isNull();
        assertThat(cc0Track.licenseType()).isEqualTo("CC0");
        assertThat(cc0Track.licenseUrl()).isEqualTo("https://creativecommons.org/publicdomain/zero/1.0/");
        assertThat(cc0Track.durationSec()).isEqualTo(125);
        assertThat(cc0Track.genre()).isEqualTo("Hindi");

        mockServer.verify();
    }

    @Test
    void licenseValidation_supportsAllAllowedCcVariantsAndRejectsInvalidOrMissing() {
        assertThat(LicenseValidator.validate("http://creativecommons.org/licenses/by/4.0/"))
                .contains(new LicenseValidator.ValidatedLicense("CC BY", "https://creativecommons.org/licenses/by/4.0/"));
        assertThat(LicenseValidator.validate("https://creativecommons.org/licenses/by-sa/3.0/deed.en"))
                .contains(new LicenseValidator.ValidatedLicense("CC BY-SA", "https://creativecommons.org/licenses/by-sa/3.0/"));
        assertThat(LicenseValidator.validate("https://creativecommons.org/licenses/by-nd/4.0/"))
                .contains(new LicenseValidator.ValidatedLicense("CC BY-ND", "https://creativecommons.org/licenses/by-nd/4.0/"));
        assertThat(LicenseValidator.validate("https://creativecommons.org/licenses/by-nc/4.0/"))
                .contains(new LicenseValidator.ValidatedLicense("CC BY-NC", "https://creativecommons.org/licenses/by-nc/4.0/"));
        assertThat(LicenseValidator.validate("https://creativecommons.org/licenses/by-nc-sa/2.5/"))
                .contains(new LicenseValidator.ValidatedLicense("CC BY-NC-SA", "https://creativecommons.org/licenses/by-nc-sa/2.5/"));
        assertThat(LicenseValidator.validate("https://creativecommons.org/licenses/by-nc-nd/3.0/"))
                .contains(new LicenseValidator.ValidatedLicense("CC BY-NC-ND", "https://creativecommons.org/licenses/by-nc-nd/3.0/"));
        assertThat(LicenseValidator.validate("https://creativecommons.org/licenses/publicdomain/"))
                .contains(new LicenseValidator.ValidatedLicense("Public Domain", "https://creativecommons.org/licenses/publicdomain/"));

        assertThat(LicenseValidator.validate(null)).isEmpty();
        assertThat(LicenseValidator.validate("")).isEmpty();
        assertThat(LicenseValidator.validate("https://example.com/license")).isEmpty();
        assertThat(LicenseValidator.validate("https://creativecommons.org/licenses/sampling+/1.0/")).isEmpty();
    }

    @Test
    void fetchTracks_rejectsMissingLicenseUnrecognizedLicenseRestrictedItemsShortAndUnverifiableFiles() {
        mockDiscoveryResponse("""
                {
                  "response": {
                    "docs": [
                      { "identifier": "missing-lic" },
                      { "identifier": "bad-lic", "licenseurl": "https://example.org/custom" },
                      { "identifier": "restricted-item", "licenseurl": "https://creativecommons.org/licenses/by/4.0/" },
                      { "identifier": "mixed-files", "licenseurl": "https://creativecommons.org/licenses/by-sa/4.0/" }
                    ]
                  }
                }
                """);

        mockMetadataResponse("missing-lic", """
                {
                  "metadata": { "identifier": "missing-lic", "title": "No License" },
                  "files": [ { "name": "track.mp3", "format": "MP3", "length": "120" } ]
                }
                """);

        mockMetadataResponse("bad-lic", """
                {
                  "metadata": { "identifier": "bad-lic", "licenseurl": "https://example.org/custom" },
                  "files": [ { "name": "track.mp3", "format": "MP3", "length": "120" } ]
                }
                """);

        mockMetadataResponse("restricted-item", """
                {
                  "metadata": { "identifier": "restricted-item", "access-restricted-item": "true", "licenseurl": "https://creativecommons.org/licenses/by/4.0/" },
                  "files": [ { "name": "track.mp3", "format": "MP3", "length": "120" } ]
                }
                """);

        mockMetadataResponse("mixed-files", """
                {
                  "metadata": { "identifier": "mixed-files", "title": "Album", "creator": "Artist", "subject": "carnatic", "licenseurl": "https://creativecommons.org/licenses/by-sa/4.0/" },
                  "files": [
                    { "name": "too_short.mp3", "format": "MP3", "length": "29.4" },
                    { "name": "no_duration_only_size.mp3", "format": "MP3", "size": "4500000" },
                    { "name": "ogg_file.ogg", "format": "Ogg Vorbis", "length": "180" },
                    { "name": "track1.mp3", "format": "MP3", "length": "90", "title": "Track One" },
                    { "name": "track1.mp3", "format": "MP3", "length": "90", "title": "Duplicate Track One" },
                    { "name": "track2.mp3", "format": "VBR MP3", "length": "1:02:05", "title": "Track Two" }
                  ]
                }
                """);

        List<IngestedTrackData> tracks = importer.fetchTracks(60);

        assertThat(tracks).hasSize(2);
        assertThat(tracks.get(0).externalTrackId()).isEqualTo("mixed-files:track1.mp3");
        assertThat(tracks.get(0).title()).isEqualTo("Track One");
        assertThat(tracks.get(0).durationSec()).isEqualTo(90);
        assertThat(tracks.get(0).licenseType()).isEqualTo("CC BY-SA");
        assertThat(tracks.get(1).externalTrackId()).isEqualTo("mixed-files:track2.mp3");
        assertThat(tracks.get(1).durationSec()).isEqualTo(3725);
        assertThat(tracks.get(1).genre()).isEqualTo("Carnatic");

        mockServer.verify();
    }

    @Test
    void fetchTracks_enforcesPerItemTrackCapAndDenylist() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer localServer = MockRestServiceServer.bindTo(builder).build();
        InternetArchiveImporter cappedImporter = new InternetArchiveImporter(
                builder, true, "https://archive.org", 60, 300, 2, 50, "OpenWave/1.0", 0L, "blocked-item"
        );

        localServer.expect(ExpectedCount.between(1, 5), requestTo(containsString("https://archive.org/advancedsearch.php")))
                .andRespond(withSuccess("""
                        {
                          "response": {
                            "docs": [
                              { "identifier": "blocked-item", "language": "tam", "licenseurl": "https://creativecommons.org/licenses/by/4.0/" },
                              { "identifier": "multi-item", "language": "tam", "licenseurl": "https://creativecommons.org/licenses/by/4.0/" }
                            ]
                          }
                        }
                        """, MediaType.APPLICATION_JSON));

        localServer.expect(requestTo("https://archive.org/metadata/multi-item"))
                .andRespond(withSuccess("""
                        {
                          "metadata": { "identifier": "multi-item", "title": "Tamil Album", "language": "tam", "licenseurl": "https://creativecommons.org/licenses/by/4.0/" },
                          "files": [
                            { "name": "t1.mp3", "format": "MP3", "length": "90" },
                            { "name": "t2.mp3", "format": "MP3", "length": "90" },
                            { "name": "t3.mp3", "format": "MP3", "length": "90" }
                          ]
                        }
                        """, MediaType.APPLICATION_JSON));

        List<IngestedTrackData> tracks = cappedImporter.fetchTracks(60);
        assertThat(tracks).hasSize(2);
        assertThat(tracks).allSatisfy(t -> assertThat(t.language()).isEqualTo("Tamil"));
        localServer.verify();
    }

    @Test
    void fetchTracks_allowlistFirstRejectsUnverifiedAndClassifiesSpokenWord() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer localServer = MockRestServiceServer.bindTo(builder).build();
        InternetArchiveImporter allowlistImporter = new InternetArchiveImporter(
                builder, true, "https://archive.org", 60, 300, 10, 50, "OpenWave/1.0", 0L,
                "blocked-item", "www.VintageSense.com", true, "", "mtg-info@upf.edu", "librivoxaudio"
        );

        localServer.expect(ExpectedCount.between(1, 5), requestTo(containsString("https://archive.org/advancedsearch.php")))
                .andRespond(withSuccess("""
                        {
                          "response": {
                            "docs": [
                              { "identifier": "www.VintageSense.com_Song1", "licenseurl": "http://creativecommons.org/publicdomain/mark/1.0/" },
                              { "identifier": "unverified-pd", "licenseurl": "http://creativecommons.org/publicdomain/mark/1.0/" },
                              { "identifier": "upf-carnatic", "licenseurl": "https://creativecommons.org/licenses/by/4.0/" },
                              { "identifier": "librivox-book", "licenseurl": "http://creativecommons.org/publicdomain/mark/1.0/" }
                            ]
                          }
                        }
                        """, MediaType.APPLICATION_JSON));

        localServer.expect(requestTo("https://archive.org/metadata/unverified-pd"))
                .andRespond(withSuccess("""
                        {
                          "metadata": { "identifier": "unverified-pd", "uploader": "random@example.com", "title": "Random PD", "licenseurl": "http://creativecommons.org/publicdomain/mark/1.0/" },
                          "files": [{ "name": "song.mp3", "format": "MP3", "length": "100" }]
                        }
                        """, MediaType.APPLICATION_JSON));

        localServer.expect(requestTo("https://archive.org/metadata/upf-carnatic"))
                .andRespond(withSuccess("""
                        {
                          "metadata": { "identifier": "upf-carnatic", "uploader": "mtg-info@upf.edu", "title": "Carnatic Research", "language": "tam", "licenseurl": "https://creativecommons.org/licenses/by/4.0/" },
                          "files": [{ "name": "kalyani.mp3", "format": "MP3", "length": "180" }]
                        }
                        """, MediaType.APPLICATION_JSON));

        localServer.expect(requestTo("https://archive.org/metadata/librivox-book"))
                .andRespond(withSuccess("""
                        {
                          "metadata": { "identifier": "librivox-book", "collection": ["librivoxaudio"], "title": "Classic Audiobook", "licenseurl": "http://creativecommons.org/publicdomain/mark/1.0/" },
                          "files": [{ "name": "ch01.mp3", "format": "MP3", "length": "300" }]
                        }
                        """, MediaType.APPLICATION_JSON));

        List<IngestedTrackData> tracks = allowlistImporter.fetchTracks(60);
        assertThat(tracks).hasSize(2);
        assertThat(tracks.get(0).externalTrackId()).isEqualTo("upf-carnatic:kalyani.mp3");
        assertThat(tracks.get(0).contentType()).isEqualTo(com.musicapp.catalog.model.ContentType.MUSIC);
        assertThat(tracks.get(1).externalTrackId()).isEqualTo("librivox-book:ch01.mp3");
        assertThat(tracks.get(1).contentType()).isEqualTo(com.musicapp.catalog.model.ContentType.SPOKEN_WORD);
        localServer.verify();
    }

    private void mockDiscoveryResponse(String json) {
        mockServer.expect(ExpectedCount.between(1, 5), requestTo(containsString("https://archive.org/advancedsearch.php")))
                .andExpect(header(HttpHeaders.USER_AGENT, "OpenWave/1.0"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));
    }

    private void mockMetadataResponse(String identifier, String json) {
        mockServer.expect(requestTo("https://archive.org/metadata/" + identifier))
                .andExpect(header(HttpHeaders.USER_AGENT, "OpenWave/1.0"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));
    }
}
