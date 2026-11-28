package com.musicapp.playlist.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.musicapp.auth.model.User;
import com.musicapp.auth.repository.UserRepository;
import com.musicapp.catalog.dto.ArtistDto;
import com.musicapp.catalog.dto.TrackDto;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.common.exception.ConflictException;
import com.musicapp.common.exception.ResourceNotFoundException;
import com.musicapp.common.exception.UnauthorizedException;
import com.musicapp.playlist.dto.LibraryDtos.*;
import com.musicapp.playlist.model.Follow;
import com.musicapp.playlist.model.Like;
import com.musicapp.playlist.model.PlayHistory;
import com.musicapp.playlist.model.UserPlayerState;
import com.musicapp.playlist.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class LibraryService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_QUEUE_SIZE = 500;
    private static final TypeReference<List<UUID>> UUID_LIST_TYPE = new TypeReference<>() {};

    private final LikeRepository likeRepository;
    private final FollowRepository followRepository;
    private final PlayHistoryRepository playHistoryRepository;
    private final UserPlayerStateRepository playerStateRepository;
    private final TrackRepository trackRepository;
    private final ArtistRepository artistRepository;
    private final UserRepository userRepository;
    private final PlaylistService playlistService;
    private final PasswordEncoder passwordEncoder;
    private final ObjectMapper objectMapper;

    public LibraryService(
            LikeRepository likeRepository,
            FollowRepository followRepository,
            PlayHistoryRepository playHistoryRepository,
            UserPlayerStateRepository playerStateRepository,
            TrackRepository trackRepository,
            ArtistRepository artistRepository,
            UserRepository userRepository,
            PlaylistService playlistService,
            PasswordEncoder passwordEncoder,
            ObjectMapper objectMapper
    ) {
        this.likeRepository = likeRepository;
        this.followRepository = followRepository;
        this.playHistoryRepository = playHistoryRepository;
        this.playerStateRepository = playerStateRepository;
        this.trackRepository = trackRepository;
        this.artistRepository = artistRepository;
        this.userRepository = userRepository;
        this.playlistService = playlistService;
        this.passwordEncoder = passwordEncoder;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public void likeTrack(UUID userId, UUID trackId) {
        Track track = trackRepository.findByIdAndStatus(trackId, TrackStatus.ACTIVE)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found: " + trackId));
        var id = new Like.UserTrackId(userId, trackId);
        if (!likeRepository.existsById(id)) {
            Like like = new Like();
            like.setId(id);
            like.setTrack(track);
            likeRepository.save(like);
        }
    }

    @Transactional
    public void unlikeTrack(UUID userId, UUID trackId) {
        likeRepository.deleteById(new Like.UserTrackId(userId, trackId));
    }

    @Transactional
    public void followArtist(UUID userId, UUID artistId) {
        Artist artist = artistRepository.findById(artistId)
                .orElseThrow(() -> new ResourceNotFoundException("Artist not found: " + artistId));
        var id = new Follow.UserArtistId(userId, artistId);
        if (!followRepository.existsById(id)) {
            Follow follow = new Follow();
            follow.setId(id);
            follow.setArtist(artist);
            followRepository.save(follow);
        }
    }

    @Transactional
    public void unfollowArtist(UUID userId, UUID artistId) {
        followRepository.deleteById(new Follow.UserArtistId(userId, artistId));
    }

    @Transactional
    public void recordPlay(UUID nullableUserId, RecordPlayRequest request) {
        Track track = trackRepository.findByIdAndStatus(request.trackId(), TrackStatus.ACTIVE)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found: " + request.trackId()));
        PlayHistory history = new PlayHistory();
        history.setUserId(nullableUserId);
        history.setTrack(track);
        history.setDevice(request.device());
        playHistoryRepository.save(history);
    }

    @Transactional(readOnly = true)
    public LibraryResponse getLibrary(UUID userId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        PageRequest pageable = PageRequest.of(safePage, safeSize);

        Page<TrackDto> likedTracks = likeRepository
                .findByIdUserIdAndTrackStatusOrderByCreatedAtDesc(userId, TrackStatus.ACTIVE, pageable)
                .map(like -> TrackDto.from(like.getTrack()));

        PagedResponse<PlaylistSummaryDto> playlists = playlistService.listUserPlaylists(userId, safePage, safeSize);

        Page<ArtistDto> followedArtists = followRepository.findByIdUserIdOrderByCreatedAtDesc(userId, pageable)
                .map(f -> ArtistDto.from(f.getArtist()));

        return new LibraryResponse(
                PagedResponse.from(likedTracks),
                playlists,
                PagedResponse.from(followedArtists)
        );
    }

    @Transactional(readOnly = true)
    public PagedResponse<PlayHistoryItemDto> getHistory(UUID userId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        Page<PlayHistoryItemDto> history = playHistoryRepository
                .findByUserIdAndTrackStatusOrderByPlayedAtDesc(userId, TrackStatus.ACTIVE, PageRequest.of(safePage, safeSize))
                .map(ph -> new PlayHistoryItemDto(ph.getId(), TrackDto.from(ph.getTrack()), ph.getPlayedAt(), ph.getDevice()));
        return PagedResponse.from(history);
    }

    @Transactional(readOnly = true)
    public PlayerStateDto getPlayerState(UUID userId) {
        return playerStateRepository.findById(userId)
                .map(this::toDto)
                .orElseGet(() -> new PlayerStateDto(List.of(), -1, 0, 0, Instant.now()));
    }

    @Transactional
    public PlayerStateDto updatePlayerState(UUID userId, UpdatePlayerStateRequest request) {
        UserPlayerState existing = playerStateRepository.findById(userId).orElse(null);
        long currentVersion = existing != null ? existing.getVersion() : 0L;

        if (request.baseVersion() != currentVersion) {
            PlayerStateDto serverState = existing != null
                    ? toDto(existing)
                    : new PlayerStateDto(List.of(), -1, 0, 0, Instant.now());
            throw new ConflictException("Player state version conflict", serverState);
        }

        List<UUID> cappedIds = request.queueTrackIds().stream()
                .limit(MAX_QUEUE_SIZE)
                .toList();

        // Filter out any removed or non-existent tracks while preserving order
        Map<UUID, Track> activeById = new HashMap<>();
        if (!cappedIds.isEmpty()) {
            trackRepository.findByIdInAndStatus(cappedIds, TrackStatus.ACTIVE)
                    .forEach(t -> activeById.put(t.getId(), t));
        }
        List<UUID> validIds = cappedIds.stream()
                .filter(activeById::containsKey)
                .toList();

        int safeIndex = validIds.isEmpty()
                ? -1
                : Math.min(Math.max(0, request.currentIndex()), validIds.size() - 1);
        double safePos = Math.max(0, request.positionSec());

        UserPlayerState state = existing != null ? existing : new UserPlayerState();
        state.setUserId(userId);
        state.setQueueTrackIds(serializeIds(validIds));
        state.setCurrentIndex(safeIndex);
        state.setPositionSec(safePos);
        state.setVersion(currentVersion + 1);
        state = playerStateRepository.save(state);

        return toDto(state, validIds, activeById);
    }

    @Transactional
    public void deleteAccount(UUID userId, String password) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new UnauthorizedException("Invalid password");
        }
        // Deleting the user cascades to refresh_tokens, playlists, likes, follows, and user_player_state.
        // play_history rows are anonymized (user_id set to NULL) via ON DELETE SET NULL.
        userRepository.delete(user);
    }

    private PlayerStateDto toDto(UserPlayerState state) {
        List<UUID> ids = deserializeIds(state.getQueueTrackIds());
        Map<UUID, Track> activeById = new HashMap<>();
        if (!ids.isEmpty()) {
            trackRepository.findByIdInAndStatus(ids, TrackStatus.ACTIVE)
                    .forEach(t -> activeById.put(t.getId(), t));
        }
        return toDto(state, ids, activeById);
    }

    private PlayerStateDto toDto(UserPlayerState state, List<UUID> ids, Map<UUID, Track> activeById) {
        List<TrackDto> tracks = ids.stream()
                .map(activeById::get)
                .filter(Objects::nonNull)
                .map(TrackDto::from)
                .toList();
        int safeIndex = tracks.isEmpty()
                ? -1
                : Math.min(Math.max(0, state.getCurrentIndex()), tracks.size() - 1);
        return new PlayerStateDto(tracks, safeIndex, state.getPositionSec(), state.getVersion(), state.getUpdatedAt());
    }

    private String serializeIds(List<UUID> ids) {
        try {
            return objectMapper.writeValueAsString(ids);
        } catch (Exception ex) {
            return "[]";
        }
    }

    private List<UUID> deserializeIds(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, UUID_LIST_TYPE);
        } catch (Exception ex) {
            return List.of();
        }
    }
}
