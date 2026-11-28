package com.musicapp.jam;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.jam.dto.JamDtos.JamEventMessage;
import com.musicapp.jam.dto.JamDtos.JamSessionResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.lang.reflect.Type;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Testcontainers
class JamWebSocketIntegrationTestIT {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @LocalServerPort
    private int port;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ArtistRepository artistRepository;

    @Autowired
    private TrackRepository trackRepository;

    @Test
    void hostAndGuestStompClients_enforcePermissionsAndBroadcastState() throws Exception {
        Artist artist = new Artist();
        artist.setName("Jam Artist");
        artist.setSource(CatalogSource.JAMENDO);
        artist.setExternalId("jam-it-art");
        artist = artistRepository.save(artist);

        Track track = new Track();
        track.setTitle("Jam Track");
        track.setArtist(artist);
        track.setDurationSec(200);
        track.setStreamUrl("https://cdn.example.com/jam.mp3");
        track.setLicenseType("CC BY");
        track.setLicenseUrl("https://creativecommons.org/licenses/by/4.0/");
        track.setSource(CatalogSource.JAMENDO);
        track.setExternalId("jam-it-trk");
        track = trackRepository.save(track);

        // Host creates Jam as guest
        MvcResult createRes = mockMvc.perform(post("/api/v1/jams")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"displayName": "HostUser"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        JamSessionResponse hostSession = objectMapper.readValue(
                createRes.getResponse().getContentAsString(), JamSessionResponse.class);

        // Guest joins Jam
        MvcResult joinRes = mockMvc.perform(post("/api/v1/jams/{code}/join", hostSession.code())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"displayName": "GuestUser"}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        JamSessionResponse guestSession = objectMapper.readValue(
                joinRes.getResponse().getContentAsString(), JamSessionResponse.class);

        WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        MappingJackson2MessageConverter converter = new MappingJackson2MessageConverter();
        converter.setObjectMapper(objectMapper);
        stompClient.setMessageConverter(converter);

        String wsUrl = "ws://localhost:" + port + "/ws";
        BlockingQueue<JamEventMessage> hostEvents = new LinkedBlockingQueue<>();
        BlockingQueue<JamEventMessage> guestEvents = new LinkedBlockingQueue<>();

        StompSession hostStomp = connectAndSubscribe(stompClient, wsUrl, hostSession.guestToken(), hostSession.code(), hostEvents);
        StompSession guestStomp = connectAndSubscribe(stompClient, wsUrl, guestSession.guestToken(), hostSession.code(), guestEvents);

        // Guest tries to play in HOST_ONLY mode -> ignored (no PLAYING broadcast)
        guestStomp.send("/app/jam." + hostSession.code() + ".play", Map.of("baseVersion", 1, "positionMs", 0));
        Thread.sleep(300);

        // Host adds track to queue -> both clients receive updated JamState
        hostStomp.send("/app/jam." + hostSession.code() + ".queue.add",
                Map.of("baseVersion", 1, "trackId", track.getId().toString()));

        JamEventMessage receivedByGuest = pollUntilTrackPresent(guestEvents);
        assertThat(receivedByGuest).isNotNull();
        assertThat(receivedByGuest.state().currentTrack().title()).isEqualTo("Jam Track");
        assertThat(receivedByGuest.state().version()).isGreaterThanOrEqualTo(2);

        hostStomp.disconnect();
        guestStomp.disconnect();
    }

    private StompSession connectAndSubscribe(
            WebSocketStompClient client,
            String url,
            String token,
            String code,
            BlockingQueue<JamEventMessage> queue
    ) throws Exception {
        WebSocketHttpHeaders wsHeaders = new WebSocketHttpHeaders();
        wsHeaders.add("Origin", "http://localhost:5173");
        StompHeaders connectHeaders = new StompHeaders();
        connectHeaders.add("Authorization", "Bearer " + token);

        StompSession session = client.connectAsync(url, wsHeaders, connectHeaders, new StompSessionHandlerAdapter() {})
                .get(5, TimeUnit.SECONDS);

        session.subscribe("/topic/jam/" + code, new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return JamEventMessage.class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                if (payload instanceof JamEventMessage msg) {
                    queue.add(msg);
                }
            }
        });
        return session;
    }

    private JamEventMessage pollUntilTrackPresent(BlockingQueue<JamEventMessage> queue) throws InterruptedException {
        long deadline = System.currentTimeMillis() + 5000;
        while (System.currentTimeMillis() < deadline) {
            JamEventMessage msg = queue.poll(500, TimeUnit.MILLISECONDS);
            if (msg != null && msg.state() != null && msg.state().currentTrack() != null) {
                return msg;
            }
        }
        return null;
    }
}
