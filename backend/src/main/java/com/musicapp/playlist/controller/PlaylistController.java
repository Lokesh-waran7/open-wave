package com.musicapp.playlist.controller;

import com.musicapp.auth.security.AuthenticatedUser;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.playlist.dto.LibraryDtos.*;
import com.musicapp.playlist.service.PlaylistService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/playlists")
@Tag(name = "Playlists", description = "Authenticated playlist CRUD and track ordering")
public class PlaylistController {

    private final PlaylistService playlistService;

    public PlaylistController(PlaylistService playlistService) {
        this.playlistService = playlistService;
    }

    @GetMapping
    @Operation(summary = "List the authenticated user's playlists")
    public PagedResponse<PlaylistSummaryDto> list(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return playlistService.listUserPlaylists(user.id(), page, size);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a new playlist")
    public PlaylistSummaryDto create(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody CreatePlaylistRequest request
    ) {
        return playlistService.createPlaylist(user.id(), request);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get playlist details and ordered tracks")
    public PlaylistDetailDto get(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID id
    ) {
        return playlistService.getPlaylist(user.id(), id);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Rename or update a playlist")
    public PlaylistSummaryDto update(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID id,
            @Valid @RequestBody UpdatePlaylistRequest request
    ) {
        return playlistService.updatePlaylist(user.id(), id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a playlist")
    public void delete(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID id
    ) {
        playlistService.deletePlaylist(user.id(), id);
    }

    @PostMapping("/{id}/tracks")
    @Operation(summary = "Add a track to a playlist")
    public PlaylistDetailDto addTrack(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID id,
            @Valid @RequestBody AddTrackRequest request
    ) {
        return playlistService.addTrack(user.id(), id, request.trackId());
    }

    @DeleteMapping("/{id}/tracks/{trackId}")
    @Operation(summary = "Remove a track from a playlist")
    public PlaylistDetailDto removeTrack(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID id,
            @PathVariable UUID trackId
    ) {
        return playlistService.removeTrack(user.id(), id, trackId);
    }

    @PutMapping("/{id}/reorder")
    @Operation(summary = "Reorder tracks in a playlist")
    public PlaylistDetailDto reorder(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID id,
            @Valid @RequestBody ReorderTracksRequest request
    ) {
        return playlistService.reorderTracks(user.id(), id, request.orderedTrackIds());
    }
}
