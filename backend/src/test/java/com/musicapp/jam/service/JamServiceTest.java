package com.musicapp.jam.service;

import com.musicapp.auth.repository.UserRepository;
import com.musicapp.auth.service.JwtService;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.common.exception.ResourceNotFoundException;
import com.musicapp.common.exception.UnauthorizedException;
import com.musicapp.jam.dto.JamDtos.*;
import com.musicapp.jam.model.JamControlMode;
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

import java.time.Duration;
import java.time.Instant;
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
        assertThat(s2.queue()).extracting(q -> q.track().id()).containsExactly(t1.getId(), t2.getId());
        UUID q1 = s2.queue().get(0).queueItemId();
        UUID q2 = s2.queue().get(1).queueItemId();

        JamStateDto s3 = jamService.reorderQueue(code, host, s2.version(), List.of(q2, q1));
        assertThat(s3.queue()).extracting(q -> q.track().id()).containsExactly(t2.getId(), t1.getId());

        // Removing currently playing entry (t1) advances currentTrack to remaining entry (t2)
        JamStateDto s4 = jamService.removeFromQueue(code, host, s3.version(), q1);
        assertThat(s4.queue()).extracting(q -> q.track().id()).containsExactly(t2.getId());
        assertThat(s4.currentTrack().id()).isEqualTo(t2.getId());

        // Stale baseVersion does not mutate and returns latest state
        JamStateDto stale = jamService.removeFromQueue(code, host, 1, q2);
        assertThat(stale.version()).isEqualTo(s4.version());
        assertThat(stale.queue()).hasSize(1);

        // Host clearQueue empties queue and pauses
        JamStateDto cleared = jamService.clearQueue(code, host, s4.version());
        assertThat(cleared.queue()).isEmpty();
        assertThat(cleared.currentTrack()).isNull();

        // Participant cap at 20 (1 host + 19 guests = 20; 21st rejected)
        for (int i = 1; i <= 19; i++) {
            jamService.joinJam(code, null, new JoinJamRequest("Guest " + i));
        }
        assertThatThrownBy(() -> jamService.joinJam(code, null, new JoinJamRequest("Guest 20")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("20");
    }

    @Test
    void controlModes_suggestApprovalAndEveryonePermissions() {
        JamSessionResponse hostSession = jamService.createJam(null, new CreateJamRequest("Host", null, null));
        String code = hostSession.code();
        JamPrincipal host = new JamPrincipal(hostSession.participantId(), "Host", true, code);
        JamSessionResponse guestSession = jamService.joinJam(code, null, new JoinJamRequest("Guest"));
        JamPrincipal guest = new JamPrincipal(guestSession.participantId(), "Guest", true, code);

        Track t1 = sampleTrack(UUID.randomUUID(), "Suggested Track");
        Track t2 = sampleTrack(UUID.randomUUID(), "Direct Track");
        when(trackRepository.findByIdAndStatus(t1.getId(), TrackStatus.ACTIVE)).thenReturn(Optional.of(t1));
        when(trackRepository.findByIdAndStatus(t2.getId(), TrackStatus.ACTIVE)).thenReturn(Optional.of(t2));

        // Guest cannot change control mode
        assertThatThrownBy(() -> jamService.changeControlMode(code, guest, 1, JamControlMode.EVERYONE))
                .isInstanceOf(UnauthorizedException.class);

        // Host switches to SUGGEST mode
        JamStateDto suggestState = jamService.changeControlMode(code, host, 1, JamControlMode.SUGGEST);
        assertThat(suggestState.controlMode()).isEqualTo(JamControlMode.SUGGEST);

        // Guest cannot directly add to queue in SUGGEST mode, but can suggest
        assertThatThrownBy(() -> jamService.addToQueue(code, guest, suggestState.version(), t1.getId()))
                .isInstanceOf(UnauthorizedException.class);

        JamStateDto withSuggestion = jamService.suggestTrack(code, guest, t1.getId());
        assertThat(withSuggestion.suggestions()).hasSize(1);
        assertThat(withSuggestion.queue()).isEmpty();

        // Guest cannot approve own suggestion
        UUID suggestionId = withSuggestion.suggestions().get(0).suggestionId();
        assertThatThrownBy(() -> jamService.approveSuggestion(code, guest, withSuggestion.version(), suggestionId))
                .isInstanceOf(UnauthorizedException.class);

        // Host approves -> moves to queue and sets currentTrack
        JamStateDto approved = jamService.approveSuggestion(code, host, withSuggestion.version(), suggestionId);
        assertThat(approved.suggestions()).isEmpty();
        assertThat(approved.queue()).extracting(q -> q.track().id()).containsExactly(t1.getId());

        // Host switches to EVERYONE -> guest can add/play directly
        JamStateDto everyoneState = jamService.changeControlMode(code, host, approved.version(), JamControlMode.EVERYONE);
        JamStateDto guestAdded = jamService.addToQueue(code, guest, everyoneState.version(), t2.getId());
        assertThat(guestAdded.queue()).extracting(q -> q.track().id()).containsExactly(t1.getId(), t2.getId());
        JamStateDto guestPlayed = jamService.play(code, guest, guestAdded.version(), 1000L);
        assertThat(guestPlayed.status()).isEqualTo(JamPlaybackStatus.PLAYING);
    }

    @Test
    void hostGraceTransfer_removeParticipant_endJam_andInactivityExpiry() {
        JamService shortGraceService = new JamService(
                jamRepository, participantRepository, trackRepository, userRepository,
                jwtService, messagingTemplate, 60L, Duration.ofHours(2)
        );
        JamSessionResponse hostSession = shortGraceService.createJam(null, new CreateJamRequest("Host", null, null));
        String code = hostSession.code();
        JamPrincipal host = new JamPrincipal(hostSession.participantId(), "Host", true, code);

        JamSessionResponse guest1Session = shortGraceService.joinJam(code, null, new JoinJamRequest("FirstGuest"));
        JamSessionResponse guest2Session = shortGraceService.joinJam(code, null, new JoinJamRequest("SecondGuest"));
        JamSessionResponse guest3Session = shortGraceService.joinJam(code, null, new JoinJamRequest("ThirdGuest"));
        JamPrincipal guest1 = new JamPrincipal(guest1Session.participantId(), "FirstGuest", true, code);

        // Non-host cannot remove participants or end Jam
        assertThatThrownBy(() -> shortGraceService.removeParticipant(code, guest1, guest3Session.participantId()))
                .isInstanceOf(UnauthorizedException.class);
        assertThatThrownBy(() -> shortGraceService.endJam(code, guest1))
                .isInstanceOf(UnauthorizedException.class);

        // Host removes ThirdGuest -> ThirdGuest is blocked from rejoining during cooldown
        JamStateDto afterKick = shortGraceService.removeParticipant(code, host, guest3Session.participantId());
        assertThat(afterKick.participants()).extracting(p -> p.participantId())
                .doesNotContain(guest3Session.participantId());
        assertThatThrownBy(() -> shortGraceService.joinJam(code, null, new JoinJamRequest("ThirdGuest")))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessageContaining("removed");

        // Host disconnects and grace expires -> transfers host to longest-present remaining participant (FirstGuest)
        shortGraceService.handleDisconnect(code, hostSession.participantId());
        shortGraceService.transferHostOnGraceExpiry(code, hostSession.participantId());
        JamStateDto afterTransfer = shortGraceService.getSnapshotForPrincipal(code, guest1);
        assertThat(afterTransfer.hostId()).isEqualTo(guest1Session.participantId());

        // 2-hour inactivity expiry closes the room
        int expiredNow = shortGraceService.expireInactiveRooms(Instant.now().plus(Duration.ofMinutes(30)));
        assertThat(expiredNow).isZero();
        int expiredAfter2h = shortGraceService.expireInactiveRooms(Instant.now().plus(Duration.ofHours(2).plusSeconds(5)));
        assertThat(expiredAfter2h).isEqualTo(1);
        assertThatThrownBy(() -> shortGraceService.getPreview(code))
                .isInstanceOf(ResourceNotFoundException.class);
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
