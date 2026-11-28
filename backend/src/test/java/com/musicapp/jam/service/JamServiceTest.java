package com.musicapp.jam.service;

import com.musicapp.auth.repository.UserRepository;
import com.musicapp.auth.service.JwtService;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.common.exception.UnauthorizedException;
import com.musicapp.jam.dto.JamDtos.*;
import com.musicapp.jam.model.JamEntity;
import com.musicapp.jam.model.JamParticipantEntity;
import com.musicapp.jam.model.JamPlaybackStatus;
import com.musicapp.jam.repository.JamParticipantRepository;
import com.musicapp.jam.repository.JamRepository;
import com.musicapp.jam.security.JamPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JamServiceTest {

    @Mock
    private JamRepository jamRepository;
    @Mock
    private JamParticipantRepository participantRepository;
    @Mock
    private TrackRepository trackRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private JwtService jwtService;
    private JamService jamService;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService("test-only-64-byte-hmac-sha-secret-key-for-unit-and-integration-tests-123456", 900);
        jamService = new JamService(
                jamRepository,
                participantRepository,
                trackRepository,
                userRepository,
                jwtService,
                messagingTemplate
        );
        when(jamRepository.save(any(JamEntity.class))).thenAnswer(inv -> {
            JamEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });
        when(participantRepository.save(any(JamParticipantEntity.class))).thenAnswer(inv -> {
            JamParticipantEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });
    }

    @Test
    void createJam_generatesUnambiguousCode_andEnforcesPermissionsAndVersioning() {
        JamSessionResponse hostSession = jamService.createJam(null, new CreateJamRequest("HostAlice", null, null));
        String code = hostSession.code();

        assertThat(code).hasSize(6);
        assertThat(code).doesNotContain("0", "O", "1", "I");
        assertThat(hostSession.guestToken()).isNotBlank();

        JamSessionResponse guestSession = jamService.joinJam(code, null, new JoinJamRequest("GuestBob"));
        JamPrincipal hostPrincipal = new JamPrincipal(hostSession.participantId(), "HostAlice", true, code);
        JamPrincipal guestPrincipal = new JamPrincipal(guestSession.participantId(), "GuestBob", true, code);

        // Guest cannot play in HOST_ONLY mode
        assertThatThrownBy(() -> jamService.play(code, guestPrincipal, 1, 0L))
                .isInstanceOf(UnauthorizedException.class);

        // Host plays -> version increments to 2
        JamStateDto played = jamService.play(code, hostPrincipal, 1, 5000L);
        assertThat(played.version()).isEqualTo(2);
        assertThat(played.status()).isEqualTo(JamPlaybackStatus.PLAYING);

        // Stale baseVersion=1 is ignored (version remains 2)
        JamStateDto stale = jamService.pause(code, hostPrincipal, 1, 6000L);
        assertThat(stale.version()).isEqualTo(2);
        assertThat(stale.status()).isEqualTo(JamPlaybackStatus.PLAYING);
    }

    @Test
    void sharedQueue_supportsAddReorderRemoveAndParticipantCap() {
        JamSessionResponse hostSession = jamService.createJam(null, new CreateJamRequest("Host", null, null));
        String code = hostSession.code();
        JamPrincipal host = new JamPrincipal(hostSession.participantId(), "Host", true, code);

        Track t1 = sampleTrack(UUID.randomUUID(), "Track 1");
        Track t2 = sampleTrack(UUID.randomUUID(), "Track 2");
        when(trackRepository.findByIdAndStatus(t1.getId(), TrackStatus.ACTIVE)).thenReturn(Optional.of(t1));
        when(trackRepository.findByIdAndStatus(t2.getId(), TrackStatus.ACTIVE)).thenReturn(Optional.of(t2));

        JamStateDto s1 = jamService.addToQueue(code, host, 1, t1.getId());
        assertThat(s1.queue()).hasSize(1);
        assertThat(s1.currentTrack().id()).isEqualTo(t1.getId());

        JamStateDto s2 = jamService.addToQueue(code, host, s1.version(), t2.getId());
        assertThat(s2.queue()).extracting(t -> t.id()).containsExactly(t1.getId(), t2.getId());

        JamStateDto s3 = jamService.reorderQueue(code, host, s2.version(), List.of(t2.getId(), t1.getId()));
        assertThat(s3.queue()).extracting(t -> t.id()).containsExactly(t2.getId(), t1.getId());

        JamStateDto s4 = jamService.removeFromQueue(code, host, s3.version(), t2.getId());
        assertThat(s4.queue()).extracting(t -> t.id()).containsExactly(t1.getId());

        // Participant cap at 20 (1 host + 19 guests = 20; 21st rejected)
        for (int i = 1; i <= 19; i++) {
            jamService.joinJam(code, null, new JoinJamRequest("Guest " + i));
        }
        assertThatThrownBy(() -> jamService.joinJam(code, null, new JoinJamRequest("Guest 20")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("20");
    }

    private Track sampleTrack(UUID id, String title) {
        Artist artist = new Artist();
        artist.setId(UUID.randomUUID());
        artist.setName("Open Artist");
        artist.setSource(CatalogSource.JAMENDO);
        artist.setExternalId("art-" + id);

        Track track = new Track();
        track.setId(id);
        track.setTitle(title);
        track.setArtist(artist);
        track.setDurationSec(180);
        track.setStreamUrl("https://cdn.example.com/" + id + ".mp3");
        track.setLicenseType("CC BY");
        track.setLicenseUrl("https://creativecommons.org/licenses/by/4.0/");
        track.setSource(CatalogSource.JAMENDO);
        track.setExternalId("ext-" + id);
        track.setStatus(TrackStatus.ACTIVE);
        return track;
    }
}
