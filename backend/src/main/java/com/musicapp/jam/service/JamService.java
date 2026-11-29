package com.musicapp.jam.service;

import com.musicapp.auth.repository.UserRepository;
import com.musicapp.auth.security.AuthenticatedUser;
import com.musicapp.auth.service.JwtService;
import com.musicapp.catalog.dto.TrackDto;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.common.exception.ResourceNotFoundException;
import com.musicapp.common.exception.UnauthorizedException;
import com.musicapp.jam.dto.JamDtos.*;
import com.musicapp.jam.model.*;
import com.musicapp.jam.repository.JamParticipantRepository;
import com.musicapp.jam.repository.JamRepository;
import com.musicapp.jam.security.JamPrincipal;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class JamService {

    public static final int MAX_PARTICIPANTS = 20;
    public static final int MAX_QUEUE_SIZE = 200;
    public static final int MAX_SUGGESTIONS = 50;
    public static final Duration DEFAULT_INACTIVITY_TIMEOUT = Duration.ofHours(2);
    public static final Duration DEFAULT_REJOIN_BLOCK_DURATION = Duration.ofMinutes(5);
    private static final long SCHEDULED_START_LEAD_MS = 400L;
    private static final String CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final int CODE_LENGTH = 6;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ConcurrentHashMap<String, JamRoom> rooms = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, ScheduledFuture<?>> hostGraceTimers = new ConcurrentHashMap<>();
    private final ScheduledExecutorService graceScheduler = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "jam-host-grace");
        t.setDaemon(true);
        return t;
    });

    private final JamRepository jamRepository;
    private final JamParticipantRepository participantRepository;
    private final TrackRepository trackRepository;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final SimpMessagingTemplate messagingTemplate;
    private final long hostGraceSeconds;
    private final Duration inactivityTimeout;

    public JamService(
            JamRepository jamRepository,
            JamParticipantRepository participantRepository,
            TrackRepository trackRepository,
            UserRepository userRepository,
            JwtService jwtService,
            SimpMessagingTemplate messagingTemplate
    ) {
        this(jamRepository, participantRepository, trackRepository, userRepository, jwtService, messagingTemplate, 60L, DEFAULT_INACTIVITY_TIMEOUT);
    }

    @Autowired
    public JamService(
            JamRepository jamRepository,
            JamParticipantRepository participantRepository,
            TrackRepository trackRepository,
            UserRepository userRepository,
            JwtService jwtService,
            SimpMessagingTemplate messagingTemplate,
            @Value("${openwave.jam.host-grace-seconds:60}") long hostGraceSeconds,
            @Value("${openwave.jam.inactivity-minutes:120}") long inactivityMinutes
    ) {
        this(jamRepository, participantRepository, trackRepository, userRepository, jwtService, messagingTemplate,
                hostGraceSeconds, Duration.ofMinutes(Math.max(1, inactivityMinutes)));
    }

    public JamService(
            JamRepository jamRepository,
            JamParticipantRepository participantRepository,
            TrackRepository trackRepository,
            UserRepository userRepository,
            JwtService jwtService,
            SimpMessagingTemplate messagingTemplate,
            long hostGraceSeconds,
            Duration inactivityTimeout
    ) {
        this.jamRepository = jamRepository;
        this.participantRepository = participantRepository;
        this.trackRepository = trackRepository;
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.messagingTemplate = messagingTemplate;
        this.hostGraceSeconds = Math.max(1L, hostGraceSeconds);
        this.inactivityTimeout = inactivityTimeout;
    }

    @PreDestroy
    public void shutdownScheduler() {
        graceScheduler.shutdownNow();
    }

    @Transactional
    public JamSessionResponse createJam(AuthenticatedUser authUser, CreateJamRequest request) {
        Identity identity = resolveIdentity(authUser, request != null ? request.displayName() : null);
        String code = generateUniqueCode();

        JamEntity entity = new JamEntity();
        entity.setCode(code);
        entity.setHostId(identity.participantId());
        entity.setStatus(JamStatus.ACTIVE);
        entity.setControlMode(JamControlMode.HOST_ONLY);
        entity = jamRepository.save(entity);

        JamParticipantEntity hostRow = new JamParticipantEntity();
        hostRow.setJamId(entity.getId());
        hostRow.setUserId(identity.userUuid());
        hostRow.setGuestName(identity.isGuest() ? identity.displayName() : null);
        hostRow = participantRepository.save(hostRow);

        List<TrackDto> initialQueue = resolveActiveTracks(request != null ? request.queueTrackIds() : null);
        TrackDto initialTrack = resolveInitialTrack(request != null ? request.initialTrackId() : null, initialQueue);
        if (initialTrack != null && initialQueue.stream().noneMatch(t -> t.id().equals(initialTrack.id()))) {
            List<TrackDto> combined = new ArrayList<>();
            combined.add(initialTrack);
            combined.addAll(initialQueue);
            initialQueue = combined;
        }

        JamRoom room = new JamRoom(entity.getId(), code, identity.participantId());
        if (initialQueue.size() > MAX_QUEUE_SIZE) {
            initialQueue = initialQueue.subList(0, MAX_QUEUE_SIZE);
        }
        for (TrackDto t : initialQueue) {
            room.queue.add(createQueueItem(t, identity.participantId(), identity.displayName()));
        }
        room.currentTrack = initialTrack;
        room.participants.put(
                identity.participantId(),
                new RoomParticipant(hostRow.getId(), identity.participantId(), identity.displayName(), identity.isGuest(), Instant.now())
        );
        rooms.put(code, room);

        String guestToken = identity.isGuest()
                ? jwtService.generateJamGuestToken(identity.participantId(), identity.displayName(), code)
                : null;

        JamStateDto state = room.toStateDto();
        return new JamSessionResponse(
                code,
                "/jam/" + code,
                identity.participantId(),
                identity.displayName(),
                guestToken,
                state
        );
    }

    @Transactional(readOnly = true)
    public JamPreviewResponse getPreview(String rawCode) {
        String code = normalizeCode(rawCode);
        JamRoom room = rooms.get(code);
        if (room == null) {
            throw new ResourceNotFoundException("Jam not found or has ended: " + code);
        }
        room.lock.lock();
        try {
            RoomParticipant host = room.participants.get(room.hostId);
            String hostName = host != null ? host.displayName() : "Host";
            return new JamPreviewResponse(
                    code,
                    room.ended ? JamStatus.ENDED : JamStatus.ACTIVE,
                    hostName,
                    room.participants.size(),
                    room.currentTrack != null ? room.currentTrack.title() : null,
                    room.currentTrack != null ? room.currentTrack.artistName() : null
            );
        } finally {
            room.lock.unlock();
        }
    }

    @Transactional
    public JamSessionResponse joinJam(String rawCode, AuthenticatedUser authUser, JoinJamRequest request) {
        String code = normalizeCode(rawCode);
        JamRoom room = requireActiveRoom(code);
        Identity identity = resolveIdentity(authUser, request != null ? request.displayName() : null);

        room.lock.lock();
        try {
            if (room.ended) {
                throw new ResourceNotFoundException("Jam has ended: " + code);
            }
            if (identity.participantId().equals(room.hostId)) {
                cancelHostGraceTimer(code);
            }
            Instant now = Instant.now();
            Instant blockedUntil = room.rejoinBlockedUntil.get(identity.participantId());
            if (blockedUntil == null && identity.isGuest()) {
                blockedUntil = room.rejoinBlockedUntil.get("guestName:" + identity.displayName().toLowerCase(Locale.ROOT));
            }
            if (blockedUntil != null && now.isBefore(blockedUntil)) {
                throw new UnauthorizedException("You were removed from this Jam and cannot rejoin yet");
            }
            if (!room.participants.containsKey(identity.participantId()) && room.participants.size() >= MAX_PARTICIPANTS) {
                throw new IllegalArgumentException("Jam is full (max " + MAX_PARTICIPANTS + " participants)");
            }

            if (!room.participants.containsKey(identity.participantId())) {
                JamParticipantEntity row = new JamParticipantEntity();
                row.setJamId(room.jamId);
                row.setUserId(identity.userUuid());
                row.setGuestName(identity.isGuest() ? identity.displayName() : null);
                row = participantRepository.save(row);

                room.participants.put(
                        identity.participantId(),
                        new RoomParticipant(row.getId(), identity.participantId(), identity.displayName(), identity.isGuest(), Instant.now())
                );
            }

            room.lastActivityAt = Instant.now();
            JamStateDto state = room.toStateDto();
            broadcast(code, new JamEventMessage("jam.participants", state, state.participants(), identity.displayName() + " joined"));

            String guestToken = identity.isGuest()
                    ? jwtService.generateJamGuestToken(identity.participantId(), identity.displayName(), code)
                    : null;

            return new JamSessionResponse(
                    code,
                    "/jam/" + code,
                    identity.participantId(),
                    identity.displayName(),
                    guestToken,
                    state
            );
        } finally {
            room.lock.unlock();
        }
    }

    @Transactional
    public void leaveWithGuestToken(String rawCode, String rawToken) {
        try {
            var claims = jwtService.parseAnyTokenClaims(rawToken);
            if (!"jam_guest".equals(claims.get("typ", String.class))) {
                throw new UnauthorizedException("Invalid guest token");
            }
            String code = normalizeCode(rawCode);
            if (!code.equals(claims.get("jamCode", String.class))) {
                throw new UnauthorizedException("Guest token is not valid for Jam " + code);
            }
            leaveJam(code, claims.getSubject());
        } catch (io.jsonwebtoken.JwtException ex) {
            throw new UnauthorizedException("Invalid or expired guest token");
        }
    }

    @Transactional
    public void leaveJam(String rawCode, String participantId) {
        String code = normalizeCode(rawCode);
        JamRoom room = rooms.get(code);
        if (room == null) return;

        room.lock.lock();
        try {
            if (room.ended) return;
            RoomParticipant removed = room.participants.remove(participantId);
            if (removed == null) return;

            markParticipantLeft(removed.dbRowId());
            room.lastActivityAt = Instant.now();

            if (participantId.equals(room.hostId)) {
                cancelHostGraceTimer(code);
                if (room.participants.isEmpty()) {
                    terminateRoomLocked(room, "Host left and no participants remain");
                    return;
                }
                RoomParticipant nextHost = selectNextHost(room);
                room.hostId = nextHost.participantId();
                updateHostInDb(room.jamId, nextHost.participantId());
                room.version += 1;
                JamStateDto state = room.toStateDto();
                broadcast(code, new JamEventMessage(
                        "jam.participants",
                        state,
                        state.participants(),
                        removed.displayName() + " left; " + nextHost.displayName() + " is now host"
                ));
                return;
            }

            JamStateDto state = room.toStateDto();
            broadcast(code, new JamEventMessage("jam.participants", state, state.participants(), removed.displayName() + " left"));
        } finally {
            room.lock.unlock();
        }
    }

    public void handleDisconnect(String rawCode, String participantId) {
        String code = normalizeCode(rawCode);
        JamRoom room = rooms.get(code);
        if (room == null) return;

        boolean isHost;
        String hostDisplayName = "Host";
        room.lock.lock();
        try {
            if (room.ended || !room.participants.containsKey(participantId)) {
                return;
            }
            isHost = participantId.equals(room.hostId);
            if (isHost) {
                hostDisplayName = room.participants.get(participantId).displayName();
                JamStateDto state = room.toStateDto();
                broadcast(code, new JamEventMessage(
                        "jam.participants",
                        state,
                        state.participants(),
                        hostDisplayName + " disconnected — waiting " + hostGraceSeconds + "s before transferring host"
                ));
            }
        } finally {
            room.lock.unlock();
        }

        if (!isHost) {
            leaveJam(code, participantId);
            return;
        }

        cancelHostGraceTimer(code);
        ScheduledFuture<?> future = graceScheduler.schedule(
                () -> transferHostOnGraceExpiry(code, participantId),
                hostGraceSeconds,
                TimeUnit.SECONDS
        );
        hostGraceTimers.put(code, future);
    }

    @Transactional
    public void transferHostOnGraceExpiry(String rawCode, String expectedOldHostId) {
        String code = normalizeCode(rawCode);
        hostGraceTimers.remove(code);
        JamRoom room = rooms.get(code);
        if (room == null) return;

        room.lock.lock();
        try {
            if (room.ended || !expectedOldHostId.equals(room.hostId)) {
                return;
            }
            RoomParticipant oldHost = room.participants.remove(expectedOldHostId);
            if (oldHost != null) {
                markParticipantLeft(oldHost.dbRowId());
            }
            if (room.participants.isEmpty()) {
                terminateRoomLocked(room, "Jam ended after host disconnected");
                return;
            }
            RoomParticipant nextHost = selectNextHost(room);
            room.hostId = nextHost.participantId();
            updateHostInDb(room.jamId, nextHost.participantId());
            room.version += 1;
            room.lastActivityAt = Instant.now();
            JamStateDto state = room.toStateDto();
            broadcast(code, new JamEventMessage(
                    "jam.participants",
                    state,
                    state.participants(),
                    "Host transferred to " + nextHost.displayName()
            ));
        } finally {
            room.lock.unlock();
        }
    }

    @Scheduled(fixedDelay = 60_000L)
    @Transactional
    public void scheduledExpireInactiveRooms() {
        expireInactiveRooms(Instant.now());
    }

    @Transactional
    public int expireInactiveRooms(Instant now) {
        int expiredCount = 0;
        for (JamRoom room : List.copyOf(rooms.values())) {
            room.lock.lock();
            try {
                if (!room.ended && room.lastActivityAt.plus(inactivityTimeout).isBefore(now)) {
                    terminateRoomLocked(room, "Jam ended due to inactivity");
                    expiredCount++;
                }
            } finally {
                room.lock.unlock();
            }
        }
        return expiredCount;
    }

    public boolean isParticipant(String rawCode, JamPrincipal principal) {
        if (principal == null) return false;
        String code = normalizeCode(rawCode);
        if (principal.isGuest() && !code.equals(principal.scopedJamCode())) {
            return false;
        }
        JamRoom room = rooms.get(code);
        if (room == null || room.ended) return false;
        room.lock.lock();
        try {
            return room.participants.containsKey(principal.participantId());
        } finally {
            room.lock.unlock();
        }
    }

    public JamStateDto handleStompJoin(String rawCode, JamPrincipal principal) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            if (!room.participants.containsKey(principal.participantId())) {
                throw new UnauthorizedException("You are not a participant in Jam " + code);
            }
            if (principal.participantId().equals(room.hostId)) {
                cancelHostGraceTimer(code);
            }
            return room.toStateDto();
        } finally {
            room.lock.unlock();
        }
    }

    public JamStateDto getSnapshotForPrincipal(String rawCode, JamPrincipal principal) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            if (!room.participants.containsKey(principal.participantId())) {
                throw new UnauthorizedException("You are not a participant in Jam " + code);
            }
            return room.toStateDto();
        } finally {
            room.lock.unlock();
        }
    }

    public JamStateDto play(String rawCode, JamPrincipal principal, long baseVersion, Long positionMs) {
        return mutatePlayback(rawCode, principal, baseVersion, room -> {
            long pos = positionMs != null ? Math.max(0, positionMs) : room.currentComputedPositionMs();
            room.status = JamPlaybackStatus.PLAYING;
            room.positionMs = pos;
            room.serverTimeMs = System.currentTimeMillis() + SCHEDULED_START_LEAD_MS;
        }, "jam.state", null);
    }

    public JamStateDto pause(String rawCode, JamPrincipal principal, long baseVersion, Long positionMs) {
        return mutatePlayback(rawCode, principal, baseVersion, room -> {
            long pos = positionMs != null ? Math.max(0, positionMs) : room.currentComputedPositionMs();
            room.status = JamPlaybackStatus.PAUSED;
            room.positionMs = pos;
            room.serverTimeMs = System.currentTimeMillis();
        }, "jam.state", null);
    }

    public JamStateDto seek(String rawCode, JamPrincipal principal, long baseVersion, long positionMs) {
        return mutatePlayback(rawCode, principal, baseVersion, room -> {
            long clamped = Math.max(0, positionMs);
            if (room.currentTrack != null && room.currentTrack.durationSec() > 0) {
                clamped = Math.min(clamped, room.currentTrack.durationSec() * 1000L);
            }
            room.positionMs = clamped;
            room.serverTimeMs = System.currentTimeMillis();
        }, "jam.state", null);
    }

    public JamStateDto setTrack(String rawCode, JamPrincipal principal, long baseVersion, UUID trackId) {
        TrackDto track = trackRepository.findByIdAndStatus(trackId, TrackStatus.ACTIVE)
                .map(TrackDto::from)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found: " + trackId));
        return mutatePlayback(rawCode, principal, baseVersion, room -> {
            room.currentTrack = track;
            if (room.queue.stream().noneMatch(item -> item.track().id().equals(track.id()))) {
                room.queue.add(createQueueItem(track, principal.participantId(), participantName(room, principal.participantId())));
            }
            room.status = JamPlaybackStatus.PLAYING;
            room.positionMs = 0;
            room.serverTimeMs = System.currentTimeMillis() + SCHEDULED_START_LEAD_MS;
        }, "jam.state", null);
    }

    public JamStateDto next(String rawCode, JamPrincipal principal, long baseVersion) {
        return mutatePlayback(rawCode, principal, baseVersion, room -> {
            if (room.queue.isEmpty()) return;
            int idx = room.currentTrack == null
                    ? -1
                    : indexOfTrack(room.queue, room.currentTrack.id());
            int nextIdx = idx + 1;
            if (nextIdx >= room.queue.size()) {
                room.status = JamPlaybackStatus.PAUSED;
                room.positionMs = 0;
                room.serverTimeMs = System.currentTimeMillis();
            } else {
                room.currentTrack = room.queue.get(nextIdx).track();
                room.status = JamPlaybackStatus.PLAYING;
                room.positionMs = 0;
                room.serverTimeMs = System.currentTimeMillis() + SCHEDULED_START_LEAD_MS;
            }
        }, "jam.state", null);
    }

    public JamStateDto previous(String rawCode, JamPrincipal principal, long baseVersion) {
        return mutatePlayback(rawCode, principal, baseVersion, room -> {
            if (room.queue.isEmpty()) return;
            if (room.currentComputedPositionMs() > 3000) {
                room.positionMs = 0;
                room.serverTimeMs = System.currentTimeMillis() + SCHEDULED_START_LEAD_MS;
                return;
            }
            int idx = room.currentTrack == null
                    ? 0
                    : indexOfTrack(room.queue, room.currentTrack.id());
            int prevIdx = idx > 0 ? idx - 1 : 0;
            room.currentTrack = room.queue.get(prevIdx).track();
            room.status = JamPlaybackStatus.PLAYING;
            room.positionMs = 0;
            room.serverTimeMs = System.currentTimeMillis() + SCHEDULED_START_LEAD_MS;
        }, "jam.state", null);
    }

    public JamStateDto addToQueue(String rawCode, JamPrincipal principal, long baseVersion, UUID trackId) {
        TrackDto track = trackRepository.findByIdAndStatus(trackId, TrackStatus.ACTIVE)
                .map(TrackDto::from)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found: " + trackId));
        return mutatePlayback(
                rawCode,
                principal,
                baseVersion,
                room -> addTrackToRoomQueue(room, track, principal.participantId(), participantName(room, principal.participantId())),
                "jam.queue.add",
                null
        );
    }

    public JamStateDto removeFromQueue(String rawCode, JamPrincipal principal, long baseVersion, UUID queueItemId) {
        return mutatePlayback(rawCode, principal, baseVersion, room -> {
            int removedIdx = indexOfQueueItem(room.queue, queueItemId);
            if (removedIdx < 0) return;
            JamQueueItemDto removed = room.queue.remove(removedIdx);
            if (room.currentTrack != null && room.currentTrack.id().equals(removed.track().id())) {
                room.currentTrack = room.queue.isEmpty()
                        ? null
                        : room.queue.get(Math.min(removedIdx, room.queue.size() - 1)).track();
                room.positionMs = 0;
                room.serverTimeMs = System.currentTimeMillis();
                if (room.currentTrack == null) {
                    room.status = JamPlaybackStatus.PAUSED;
                }
            }
        }, "jam.queue.remove", null);
    }

    public JamStateDto reorderQueue(String rawCode, JamPrincipal principal, long baseVersion, List<UUID> orderedQueueItemIds) {
        return mutatePlayback(rawCode, principal, baseVersion, room -> {
            if (orderedQueueItemIds == null || orderedQueueItemIds.isEmpty()) return;
            Map<UUID, JamQueueItemDto> byId = new LinkedHashMap<>();
            for (JamQueueItemDto item : room.queue) {
                byId.put(item.queueItemId(), item);
            }
            List<JamQueueItemDto> reordered = new ArrayList<>();
            Set<UUID> seen = new HashSet<>();
            for (UUID id : orderedQueueItemIds) {
                JamQueueItemDto item = byId.get(id);
                if (item != null && seen.add(id)) {
                    reordered.add(item);
                }
            }
            for (JamQueueItemDto item : room.queue) {
                if (seen.add(item.queueItemId())) {
                    reordered.add(item);
                }
            }
            room.queue.clear();
            room.queue.addAll(reordered);
        }, "jam.queue.reorder", null);
    }

    public JamStateDto clearQueue(String rawCode, JamPrincipal principal, long baseVersion) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            requireHost(room, principal, code);
            if (baseVersion < room.version) {
                JamStateDto latest = room.toStateDto();
                broadcast(code, new JamEventMessage("jam.state", latest, latest.participants(), "Queue changed"));
                return latest;
            }
            room.queue.clear();
            room.currentTrack = null;
            room.status = JamPlaybackStatus.PAUSED;
            room.positionMs = 0;
            room.serverTimeMs = System.currentTimeMillis();
            room.version += 1;
            room.lastActivityAt = Instant.now();
            JamStateDto updated = room.toStateDto();
            broadcast(code, new JamEventMessage("jam.queue.clear", updated, updated.participants(), "Queue cleared by host"));
            return updated;
        } finally {
            room.lock.unlock();
        }
    }

    @Transactional
    public JamStateDto changeControlMode(String rawCode, JamPrincipal principal, long baseVersion, JamControlMode newMode) {
        if (newMode == null) {
            throw new IllegalArgumentException("Control mode is required");
        }
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            requireHost(room, principal, code);
            if (baseVersion < room.version) {
                JamStateDto latest = room.toStateDto();
                broadcast(code, new JamEventMessage("jam.state", latest, latest.participants(), "Queue changed"));
                return latest;
            }
            room.controlMode = newMode;
            room.version += 1;
            room.lastActivityAt = Instant.now();
            jamRepository.findById(room.jamId).ifPresent(entity -> {
                entity.setControlMode(newMode);
                jamRepository.save(entity);
            });
            JamStateDto updated = room.toStateDto();
            broadcast(code, new JamEventMessage("jam.state", updated, updated.participants(), "Control mode set to " + newMode));
            return updated;
        } finally {
            room.lock.unlock();
        }
    }

    public JamStateDto suggestTrack(String rawCode, JamPrincipal principal, UUID trackId) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        TrackDto track = trackRepository.findByIdAndStatus(trackId, TrackStatus.ACTIVE)
                .map(TrackDto::from)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found: " + trackId));
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            RoomParticipant participant = room.participants.get(principal.participantId());
            if (participant == null) {
                throw new UnauthorizedException("You are not a participant in Jam " + code);
            }
            if (room.controlMode == JamControlMode.HOST_ONLY && !principal.participantId().equals(room.hostId)) {
                throw new UnauthorizedException("Suggestions are disabled in HOST_ONLY mode");
            }
            if (room.controlMode == JamControlMode.EVERYONE || principal.participantId().equals(room.hostId)) {
                addTrackToRoomQueue(room, track, participant.participantId(), participant.displayName());
                room.version += 1;
                room.lastActivityAt = Instant.now();
                JamStateDto updated = room.toStateDto();
                broadcast(code, new JamEventMessage("jam.queue.add", updated, updated.participants(), null));
                return updated;
            }
            if (room.suggestions.size() >= MAX_SUGGESTIONS) {
                throw new IllegalArgumentException("Suggestion queue is full (max " + MAX_SUGGESTIONS + ")");
            }
            boolean alreadySuggested = room.suggestions.stream()
                    .anyMatch(s -> s.track().id().equals(track.id()));
            if (!alreadySuggested) {
                room.suggestions.add(new JamSuggestionDto(
                        UUID.randomUUID(),
                        track,
                        participant.participantId(),
                        participant.displayName(),
                        Instant.now()
                ));
                room.version += 1;
                room.lastActivityAt = Instant.now();
            }
            JamStateDto updated = room.toStateDto();
            broadcast(code, new JamEventMessage("jam.state", updated, updated.participants(), participant.displayName() + " suggested " + track.title()));
            return updated;
        } finally {
            room.lock.unlock();
        }
    }

    public JamStateDto approveSuggestion(String rawCode, JamPrincipal principal, long baseVersion, UUID suggestionId) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            requireHost(room, principal, code);
            JamSuggestionDto suggestion = removeSuggestionById(room, suggestionId);
            if (suggestion == null) {
                return room.toStateDto();
            }
            addTrackToRoomQueue(room, suggestion.track(), suggestion.suggestedByParticipantId(), suggestion.suggestedByName());
            room.version += 1;
            room.lastActivityAt = Instant.now();
            JamStateDto updated = room.toStateDto();
            broadcast(code, new JamEventMessage("jam.state", updated, updated.participants(), "Approved " + suggestion.track().title()));
            return updated;
        } finally {
            room.lock.unlock();
        }
    }

    public JamStateDto rejectSuggestion(String rawCode, JamPrincipal principal, long baseVersion, UUID suggestionId) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            requireHost(room, principal, code);
            JamSuggestionDto suggestion = removeSuggestionById(room, suggestionId);
            if (suggestion == null) {
                return room.toStateDto();
            }
            room.version += 1;
            room.lastActivityAt = Instant.now();
            JamStateDto updated = room.toStateDto();
            broadcast(code, new JamEventMessage("jam.state", updated, updated.participants(), null));
            return updated;
        } finally {
            room.lock.unlock();
        }
    }

    @Transactional
    public JamStateDto removeParticipant(String rawCode, JamPrincipal principal, String targetParticipantId) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            requireHost(room, principal, code);
            if (targetParticipantId == null || targetParticipantId.equals(room.hostId)) {
                throw new IllegalArgumentException("Host cannot remove themselves");
            }
            RoomParticipant removed = room.participants.remove(targetParticipantId);
            if (removed == null) {
                return room.toStateDto();
            }
            Instant blockUntil = Instant.now().plus(DEFAULT_REJOIN_BLOCK_DURATION);
            room.rejoinBlockedUntil.put(targetParticipantId, blockUntil);
            if (removed.isGuest()) {
                room.rejoinBlockedUntil.put("guestName:" + removed.displayName().toLowerCase(Locale.ROOT), blockUntil);
            }
            markParticipantLeft(removed.dbRowId());
            room.version += 1;
            room.lastActivityAt = Instant.now();
            JamStateDto updated = room.toStateDto();
            broadcast(code, new JamEventMessage(
                    "jam.participants",
                    updated,
                    updated.participants(),
                    removed.displayName() + " was removed by host"
            ));
            return updated;
        } finally {
            room.lock.unlock();
        }
    }

    @Transactional
    public void endJam(String rawCode, JamPrincipal principal) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            requireHost(room, principal, code);
            cancelHostGraceTimer(code);
            terminateRoomLocked(room, "Jam ended by host");
        } finally {
            room.lock.unlock();
        }
    }

    private void terminateRoomLocked(JamRoom room, String reason) {
        room.ended = true;
        room.status = JamPlaybackStatus.PAUSED;
        room.version += 1;
        Instant now = Instant.now();

        for (RoomParticipant p : room.participants.values()) {
            markParticipantLeft(p.dbRowId());
        }
        jamRepository.findById(room.jamId).ifPresent(entity -> {
            entity.setStatus(JamStatus.ENDED);
            entity.setEndedAt(now);
            jamRepository.save(entity);
        });

        JamStateDto finalState = room.toStateDto();
        rooms.remove(room.code);
        broadcast(room.code, new JamEventMessage("jam.ended", finalState, List.of(), reason));
    }

    private void markParticipantLeft(UUID dbRowId) {
        participantRepository.findById(dbRowId).ifPresent(entity -> {
            if (entity.getLeftAt() == null) {
                entity.setLeftAt(Instant.now());
                participantRepository.save(entity);
            }
        });
    }

    private void updateHostInDb(UUID jamId, String newHostId) {
        jamRepository.findById(jamId).ifPresent(entity -> {
            entity.setHostId(newHostId);
            jamRepository.save(entity);
        });
    }

    private void cancelHostGraceTimer(String code) {
        ScheduledFuture<?> existing = hostGraceTimers.remove(code);
        if (existing != null) {
            existing.cancel(false);
        }
    }

    private static RoomParticipant selectNextHost(JamRoom room) {
        return room.participants.values().stream()
                .min(Comparator.comparing(RoomParticipant::joinedAt))
                .orElseThrow();
    }

    private static void requireHost(JamRoom room, JamPrincipal principal, String code) {
        if (!room.participants.containsKey(principal.participantId())) {
            throw new UnauthorizedException("You are not a participant in Jam " + code);
        }
        if (!principal.participantId().equals(room.hostId)) {
            throw new UnauthorizedException("Only the host can perform this action");
        }
    }

    private static JamQueueItemDto createQueueItem(TrackDto track, String participantId, String displayName) {
        return new JamQueueItemDto(UUID.randomUUID(), track, participantId, displayName, Instant.now());
    }

    private static String participantName(JamRoom room, String participantId) {
        RoomParticipant p = room.participants.get(participantId);
        return p != null ? p.displayName() : "Listener";
    }

    private static void addTrackToRoomQueue(JamRoom room, TrackDto track, String participantId, String displayName) {
        if (room.queue.size() >= MAX_QUEUE_SIZE) {
            throw new IllegalArgumentException("Jam queue is full (max " + MAX_QUEUE_SIZE + " tracks)");
        }
        room.queue.add(createQueueItem(track, participantId, displayName));
        if (room.currentTrack == null) {
            room.currentTrack = track;
            room.positionMs = 0;
            room.serverTimeMs = System.currentTimeMillis();
        }
    }

    private static JamSuggestionDto removeSuggestionById(JamRoom room, UUID suggestionId) {
        Iterator<JamSuggestionDto> it = room.suggestions.iterator();
        while (it.hasNext()) {
            JamSuggestionDto s = it.next();
            if (s.suggestionId().equals(suggestionId)) {
                it.remove();
                return s;
            }
        }
        return null;
    }

    private static int indexOfTrack(List<JamQueueItemDto> queue, UUID trackId) {
        for (int i = 0; i < queue.size(); i++) {
            if (queue.get(i).track().id().equals(trackId)) return i;
        }
        return -1;
    }

    private static int indexOfQueueItem(List<JamQueueItemDto> queue, UUID queueItemId) {
        if (queueItemId == null) return -1;
        for (int i = 0; i < queue.size(); i++) {
            if (queue.get(i).queueItemId().equals(queueItemId)) return i;
        }
        return -1;
    }

    protected JamStateDto mutatePlayback(
            String rawCode,
            JamPrincipal principal,
            long baseVersion,
            java.util.function.Consumer<JamRoom> mutator,
            String eventType,
            String notice
    ) {
        String code = normalizeCode(rawCode);
        validatePrincipalScope(code, principal);
        JamRoom room = requireActiveRoom(code);
        room.lock.lock();
        try {
            if (!room.participants.containsKey(principal.participantId())) {
                throw new UnauthorizedException("You are not a participant in Jam " + code);
            }
            if (!canControlPlayback(room, principal.participantId())) {
                throw new UnauthorizedException("Only the host can control playback in " + room.controlMode + " mode");
            }
            if (baseVersion < room.version) {
                JamStateDto latest = room.toStateDto();
                broadcast(code, new JamEventMessage("jam.state", latest, latest.participants(), "Queue changed"));
                return latest;
            }
            mutator.accept(room);
            room.version += 1;
            room.lastActivityAt = Instant.now();
            JamStateDto updated = room.toStateDto();
            broadcast(code, new JamEventMessage(eventType, updated, updated.participants(), notice));
            return updated;
        } finally {
            room.lock.unlock();
        }
    }

    protected boolean canControlPlayback(JamRoom room, String participantId) {
        return participantId.equals(room.hostId) || room.controlMode == JamControlMode.EVERYONE;
    }

    protected JamRoom requireActiveRoom(String code) {
        JamRoom room = rooms.get(code);
        if (room == null || room.ended) {
            throw new ResourceNotFoundException("Jam not found or has ended: " + code);
        }
        return room;
    }

    protected void validatePrincipalScope(String code, JamPrincipal principal) {
        if (principal == null) {
            throw new UnauthorizedException("Unauthenticated");
        }
        if (principal.isGuest() && !code.equals(principal.scopedJamCode())) {
            throw new UnauthorizedException("Guest token is not valid for Jam " + code);
        }
    }

    protected void broadcast(String code, JamEventMessage event) {
        messagingTemplate.convertAndSend("/topic/jam/" + code, event);
    }

    private Identity resolveIdentity(AuthenticatedUser authUser, String requestedDisplayName) {
        if (authUser != null) {
            String name = userRepository.findById(authUser.id())
                    .map(u -> u.getDisplayName())
                    .orElse("Listener");
            return new Identity(authUser.id().toString(), authUser.id(), name, false);
        }
        String cleanName = requestedDisplayName == null ? "" : requestedDisplayName.trim();
        if (cleanName.length() < 2 || cleanName.length() > 40) {
            throw new IllegalArgumentException("Display name must be between 2 and 40 characters");
        }
        return new Identity("guest-" + UUID.randomUUID(), null, cleanName, true);
    }

    private TrackDto resolveInitialTrack(UUID trackId, List<TrackDto> fallbackQueue) {
        if (trackId != null) {
            return trackRepository.findByIdAndStatus(trackId, TrackStatus.ACTIVE)
                    .map(TrackDto::from)
                    .orElseThrow(() -> new ResourceNotFoundException("Track not found: " + trackId));
        }
        return fallbackQueue.isEmpty() ? null : fallbackQueue.get(0);
    }

    private List<TrackDto> resolveActiveTracks(List<UUID> trackIds) {
        if (trackIds == null || trackIds.isEmpty()) return List.of();
        Map<UUID, Track> byId = new HashMap<>();
        trackRepository.findByIdInAndStatus(trackIds, TrackStatus.ACTIVE)
                .forEach(t -> byId.put(t.getId(), t));
        return trackIds.stream()
                .map(byId::get)
                .filter(Objects::nonNull)
                .map(TrackDto::from)
                .toList();
    }

    private String generateUniqueCode() {
        for (int attempt = 0; attempt < 15; attempt++) {
            StringBuilder sb = new StringBuilder(CODE_LENGTH);
            for (int i = 0; i < CODE_LENGTH; i++) {
                sb.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (!rooms.containsKey(candidate) && !jamRepository.existsByCode(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Could not generate unique Jam code");
    }

    public static String normalizeCode(String rawCode) {
        return rawCode == null ? "" : rawCode.trim().toUpperCase(Locale.ROOT);
    }

    private record Identity(String participantId, UUID userUuid, String displayName, boolean isGuest) {}

    protected record RoomParticipant(
            UUID dbRowId,
            String participantId,
            String displayName,
            boolean isGuest,
            Instant joinedAt
    ) {}

    protected static final class JamRoom {
        final ReentrantLock lock = new ReentrantLock();
        final UUID jamId;
        final String code;
        String hostId;
        long version = 1;
        TrackDto currentTrack;
        final List<JamQueueItemDto> queue = new ArrayList<>();
        final List<JamSuggestionDto> suggestions = new ArrayList<>();
        JamPlaybackStatus status = JamPlaybackStatus.PAUSED;
        long positionMs = 0;
        long serverTimeMs = System.currentTimeMillis();
        JamControlMode controlMode = JamControlMode.HOST_ONLY;
        final LinkedHashMap<String, RoomParticipant> participants = new LinkedHashMap<>();
        final Map<String, Instant> rejoinBlockedUntil = new ConcurrentHashMap<>();
        boolean ended = false;
        Instant lastActivityAt = Instant.now();

        JamRoom(UUID jamId, String code, String hostId) {
            this.jamId = jamId;
            this.code = code;
            this.hostId = hostId;
        }

        long currentComputedPositionMs() {
            if (status != JamPlaybackStatus.PLAYING) {
                return positionMs;
            }
            return Math.max(0, positionMs + (System.currentTimeMillis() - serverTimeMs));
        }

        JamStateDto toStateDto() {
            List<JamParticipantDto> list = participants.values().stream()
                    .map(p -> new JamParticipantDto(
                            p.participantId(),
                            p.displayName(),
                            p.participantId().equals(hostId),
                            p.isGuest(),
                            p.joinedAt()
                    ))
                    .toList();
            return new JamStateDto(
                    jamId,
                    code,
                    version,
                    currentTrack != null ? currentTrack.id() : null,
                    currentTrack,
                    List.copyOf(queue),
                    status,
                    positionMs,
                    serverTimeMs,
                    hostId,
                    controlMode,
                    list,
                    List.copyOf(suggestions)
            );
        }
    }
}
