package com.musicapp.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class AuthAndLibraryIntegrationTestIT {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ArtistRepository artistRepository;

    @Autowired
    private TrackRepository trackRepository;

    @Test
    void unauthenticatedRequestsToProtectedEndpoints_areRejected() throws Exception {
        mockMvc.perform(get("/api/v1/playlists"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        mockMvc.perform(get("/api/v1/me/library"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/me/player-state"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void cookieModeRefreshAndLogout_rotateAndRevokeTokens() throws Exception {
        MvcResult regResult = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "cookie@example.com",
                                  "password": "Password123",
                                  "displayName": "Cookie User"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.refreshToken").doesNotExist())
                .andReturn();

        Cookie refreshCookie = regResult.getResponse().getCookie("refresh_token");
        assertThat(refreshCookie).isNotNull();
        assertThat(refreshCookie.isHttpOnly()).isTrue();

        // Missing CSRF header must be rejected with 403 JSON
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(refreshCookie))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("missing X-Requested-With header"));

        // Valid cookie + CSRF header rotates token
        MvcResult refreshResult = mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "OpenWave"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn();

        Cookie rotatedCookie = refreshResult.getResponse().getCookie("refresh_token");
        assertThat(rotatedCookie).isNotNull();
        assertThat(rotatedCookie.getValue()).isNotEqualTo(refreshCookie.getValue());

        // Logout revokes family and clears cookie
        mockMvc.perform(post("/api/v1/auth/logout")
                        .cookie(rotatedCookie)
                        .header("X-Requested-With", "OpenWave"))
                .andExpect(status().isNoContent());

        // Reuse after logout is rejected
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(rotatedCookie)
                        .header("X-Requested-With", "OpenWave"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void playlistsEnforceOwnership_andPlayerStateEnforcesOptimisticVersion_andDeleteAccountRequiresPassword() throws Exception {
        String tokenA = registerNativeAndGetAccessToken("alice@example.com", "Alice");
        String tokenB = registerNativeAndGetAccessToken("bob@example.com", "Bob");

        // Alice creates a playlist
        MvcResult createRes = mockMvc.perform(post("/api/v1/playlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "Alice Mix", "description": "Chill", "isPublic": false}
                                """))
                .andExpect(status().isCreated())
                .andReturn();

        String playlistId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                .get("id").asText();

        // Bob cannot read, update, or delete Alice's playlist
        mockMvc.perform(get("/api/v1/playlists/{id}", playlistId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/v1/playlists/{id}", playlistId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB))
                .andExpect(status().isNotFound());

        // Create an active track for sync test
        Artist artist = new Artist();
        artist.setName("Sync Artist");
        artist.setSource(CatalogSource.JAMENDO);
        artist.setExternalId("sync-art-1");
        artist = artistRepository.save(artist);

        Track track = new Track();
        track.setTitle("Sync Track");
        track.setArtist(artist);
        track.setDurationSec(180);
        track.setStreamUrl("https://cdn.example.com/sync.mp3");
        track.setLicenseType("CC BY");
        track.setLicenseUrl("https://creativecommons.org/licenses/by/4.0/");
        track.setSource(CatalogSource.JAMENDO);
        track.setExternalId("sync-trk-1");
        track = trackRepository.save(track);

        // Save player state with baseVersion=0 -> version becomes 1
        UUID unknownId = UUID.randomUUID();
        mockMvc.perform(put("/api/v1/me/player-state")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "queueTrackIds": ["%s", "%s"],
                                  "currentIndex": 0,
                                  "positionSec": 12.5,
                                  "baseVersion": 0
                                }
                                """.formatted(track.getId(), unknownId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.queue.length()").value(1));

        // Stale baseVersion=0 -> 409 Conflict with current server state
        mockMvc.perform(put("/api/v1/me/player-state")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "queueTrackIds": ["%s"],
                                  "currentIndex": 0,
                                  "positionSec": 20.0,
                                  "baseVersion": 0
                                }
                                """.formatted(track.getId())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.version").value(1));

        // Delete account requires correct password
        mockMvc.perform(delete("/api/v1/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"password": "WrongPassword1"}
                                """))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(delete("/api/v1/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"password": "Password123"}
                                """))
                .andExpect(status().isNoContent());
    }

    private String registerNativeAndGetAccessToken(String email, String displayName) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .header("X-Client-Type", "native")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "%s",
                                  "password": "Password123",
                                  "displayName": "%s"
                                }
                                """.formatted(email, displayName)))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }
}
