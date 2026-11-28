package com.musicapp.ingestion;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class JamendoImporterTest {

    private MockRestServiceServer mockServer;
    private JamendoImporter importer;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        mockServer = MockRestServiceServer.bindTo(builder).build();
        importer = new JamendoImporter(
                builder,
                true,
                "test-client-id",
                "https://api.jamendo.com/v3.0",
                200,
                "tamil,hindi",
                2
        );
    }

    @Test
    void fetchTracks_runsBaselineAndPaginatedTagsWithDeduplicationAndErrorResilience() {
        // Baseline request (no tags param, offset=0, limit=2)
        mockServer.expect(requestTo(allOf(
                        containsString("/tracks/"),
                        containsString("limit=2"),
                        containsString("offset=0"),
                        not(containsString("tags="))
                )))
                .andRespond(withSuccess(trackResultsJson(
                        trackJson("100", "Global Hit", "electronic"),
                        trackJson("101", "Shared Track", "")
                ), MediaType.APPLICATION_JSON));

        // Tag: tamil page 0 (returns 2 items -> triggers page 1)
        mockServer.expect(requestTo(allOf(
                        containsString("tags=tamil"),
                        containsString("offset=0"),
                        containsString("limit=2")
                )))
                .andRespond(withSuccess(trackResultsJson(
                        trackJson("101", "Shared Track", ""),
                        trackJson("201", "Chennai Beat", "")
                ), MediaType.APPLICATION_JSON));

        // Tag: tamil page 1 (returns 1 item -> stops pagination)
        mockServer.expect(requestTo(allOf(
                        containsString("tags=tamil"),
                        containsString("offset=2"),
                        containsString("limit=2")
                )))
                .andRespond(withSuccess(trackResultsJson(
                        trackJson("202", "Madurai Breeze", "fusion")
                ), MediaType.APPLICATION_JSON));

        // Tag: hindi page 0 fails with 429; remaining flow continues safely
        mockServer.expect(requestTo(allOf(
                        containsString("tags=hindi"),
                        containsString("offset=0")
                )))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        List<IngestedTrackData> tracks = importer.fetchTracks(2);

        assertThat(tracks).hasSize(4);
        assertThat(tracks).extracting(IngestedTrackData::externalTrackId)
                .containsExactly("100", "101", "201", "202");

        // Baseline track keeps its existing genre
        assertThat(tracks.get(0).genre()).isEqualTo("electronic");
        // Tag-discovered track without genre preserves matched tag cleanly
        assertThat(tracks.get(2).genre()).isEqualTo("Tamil");
        // Tag-discovered track with existing genre does not overwrite it
        assertThat(tracks.get(3).genre()).isEqualTo("fusion");

        mockServer.verify();
    }

    private static String trackResultsJson(String... items) {
        return "{\"results\":[" + String.join(",", items) + "]}";
    }

    private static String trackJson(String id, String name, String genre) {
        String genresArray = (genre == null || genre.isBlank()) ? "[]" : "[\"" + genre + "\"]";
        return """
                {
                  "id": "%s",
                  "name": "%s",
                  "duration": 210,
                  "audio": "https://cdn.jamendo.com/%s.mp3",
                  "license_ccurl": "https://creativecommons.org/licenses/by/4.0/",
                  "artist_id": "art-%s",
                  "artist_name": "Artist %s",
                  "musicinfo": { "tags": { "genres": %s } }
                }
                """.formatted(id, name, id, id, id, genresArray);
    }
}
