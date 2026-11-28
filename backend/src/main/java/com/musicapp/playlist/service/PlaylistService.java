package com.musicapp.playlist.service;

import com.musicapp.catalog.dto.TrackDto;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.common.exception.ResourceNotFoundException;
import com.musicapp.playlist.dto.LibraryDtos.*;
import com.musicapp.playlist.model.Playlist;
import com.musicapp.playlist.model.PlaylistTrack;
import com.musicapp.playlist.repository.PlaylistRepository;
import com.musicapp.playlist.repository.PlaylistTrackRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class PlaylistService {

    private static final int MAX_PAGE_SIZE = 50;

    private final PlaylistRepository playlistRepository;
    private final PlaylistTrackRepository playlistTrackRepository;
    private final TrackRepository trackRepository;

    public PlaylistService(
            PlaylistRepository playlistRepository,
            PlaylistTrackRepository playlistTrackRepository,
            TrackRepository trackRepository
    ) {
        this.playlistRepository = playlistRepository;
        this.playlistTrackRepository = playlistTrackRepository;
        this.trackRepository = trackRepository;
    }

    @Transactional(readOnly = true)
    public PagedResponse<PlaylistSummaryDto> listUserPlaylists(UUID userId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        Page<PlaylistSummaryDto> result = playlistRepository
                .findByOwnerIdOrderByUpdatedAtDesc(userId, PageRequest.of(safePage, safeSize))
                .map(p -> PlaylistSummaryDto.from(p, playlistTrackRepository.countByIdPlaylistId(p.getId())));
        return PagedResponse.from(result);
    }

    @Transactional(readOnly = true)
    public PlaylistDetailDto getPlaylist(UUID userId, UUID playlistId) {
        Playlist playlist = requireOwnedPlaylist(userId, playlistId);
        List<TrackDto> tracks = playlistTrackRepository.findByIdPlaylistIdOrderByPositionAsc(playlistId)
                .stream()
                .map(PlaylistTrack::getTrack)
                .filter(t -> t.getStatus() == TrackStatus.ACTIVE)
                .map(TrackDto::from)
                .toList();
        return new PlaylistDetailDto(PlaylistSummaryDto.from(playlist, tracks.size()), tracks);
    }

    @Transactional
    public PlaylistSummaryDto createPlaylist(UUID userId, CreatePlaylistRequest request) {
        Playlist playlist = new Playlist();
        playlist.setOwnerId(userId);
        playlist.setName(request.name().trim());
        playlist.setDescription(request.description() != null ? request.description().trim() : null);
        playlist.setPublic(request.isPublic());
        playlist = playlistRepository.save(playlist);
        return PlaylistSummaryDto.from(playlist, 0);
    }

    @Transactional
    public PlaylistSummaryDto updatePlaylist(UUID userId, UUID playlistId, UpdatePlaylistRequest request) {
        Playlist playlist = requireOwnedPlaylist(userId, playlistId);
        playlist.setName(request.name().trim());
        playlist.setDescription(request.description() != null ? request.description().trim() : null);
        playlist.setPublic(request.isPublic());
        playlist = playlistRepository.save(playlist);
        long count = playlistTrackRepository.countByIdPlaylistId(playlistId);
        return PlaylistSummaryDto.from(playlist, count);
    }

    @Transactional
    public void deletePlaylist(UUID userId, UUID playlistId) {
        Playlist playlist = requireOwnedPlaylist(userId, playlistId);
        playlistRepository.delete(playlist);
    }

    @Transactional
    public PlaylistDetailDto addTrack(UUID userId, UUID playlistId, UUID trackId) {
        Playlist playlist = requireOwnedPlaylist(userId, playlistId);
        Track track = trackRepository.findByIdAndStatus(trackId, TrackStatus.ACTIVE)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found: " + trackId));

        var id = new PlaylistTrack.PlaylistTrackId(playlistId, trackId);
        if (!playlistTrackRepository.existsById(id)) {
            int nextPos = (int) playlistTrackRepository.countByIdPlaylistId(playlistId);
            PlaylistTrack pt = new PlaylistTrack();
            pt.setId(id);
            pt.setTrack(track);
            pt.setPosition(nextPos);
            playlistTrackRepository.save(pt);
        }
        return getPlaylist(playlist.getOwnerId(), playlistId);
    }

    @Transactional
    public PlaylistDetailDto removeTrack(UUID userId, UUID playlistId, UUID trackId) {
        requireOwnedPlaylist(userId, playlistId);
        playlistTrackRepository.deleteByIdPlaylistIdAndIdTrackId(playlistId, trackId);

        List<PlaylistTrack> remaining = playlistTrackRepository.findByIdPlaylistIdOrderByPositionAsc(playlistId);
        for (int i = 0; i < remaining.size(); i++) {
            remaining.get(i).setPosition(i);
        }
        playlistTrackRepository.saveAll(remaining);
        return getPlaylist(userId, playlistId);
    }

    @Transactional
    public PlaylistDetailDto reorderTracks(UUID userId, UUID playlistId, List<UUID> orderedTrackIds) {
        requireOwnedPlaylist(userId, playlistId);
        List<PlaylistTrack> existing = playlistTrackRepository.findByIdPlaylistIdOrderByPositionAsc(playlistId);
        Map<UUID, PlaylistTrack> byTrackId = new HashMap<>();
        for (PlaylistTrack pt : existing) {
            byTrackId.put(pt.getId().getTrackId(), pt);
        }

        int pos = 0;
        Set<UUID> seen = new HashSet<>();
        for (UUID trackId : orderedTrackIds) {
            PlaylistTrack pt = byTrackId.get(trackId);
            if (pt != null && seen.add(trackId)) {
                pt.setPosition(pos++);
            }
        }
        for (PlaylistTrack pt : existing) {
            if (seen.add(pt.getId().getTrackId())) {
                pt.setPosition(pos++);
            }
        }
        playlistTrackRepository.saveAll(existing);
        return getPlaylist(userId, playlistId);
    }

    private Playlist requireOwnedPlaylist(UUID userId, UUID playlistId) {
        return playlistRepository.findByIdAndOwnerId(playlistId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Playlist not found: " + playlistId));
    }
}
