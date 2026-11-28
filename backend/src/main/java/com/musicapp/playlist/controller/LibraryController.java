package com.musicapp.playlist.controller;

import com.musicapp.auth.security.AuthenticatedUser;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.playlist.dto.LibraryDtos.*;
import com.musicapp.playlist.service.LibraryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Library & Sync", description = "Likes, follows, play history, player state sync, and account deletion")
public class LibraryController {

    private final LibraryService libraryService;

    public LibraryController(LibraryService libraryService) {
        this.libraryService = libraryService;
    }

    @PostMapping("/likes/{trackId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Like a track")
    public void likeTrack(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID trackId
    ) {
        libraryService.likeTrack(user.id(), trackId);
    }

    @DeleteMapping("/likes/{trackId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Unlike a track")
    public void unlikeTrack(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID trackId
    ) {
        libraryService.unlikeTrack(user.id(), trackId);
    }

    @PostMapping("/follows/{artistId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Follow an artist")
    public void followArtist(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID artistId
    ) {
        libraryService.followArtist(user.id(), artistId);
    }

    @DeleteMapping("/follows/{artistId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Unfollow an artist")
    public void unfollowArtist(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID artistId
    ) {
        libraryService.unfollowArtist(user.id(), artistId);
    }

    @PostMapping("/plays")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Record a play event (allowed for guests and logged-in users)")
    public void recordPlay(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody RecordPlayRequest request
    ) {
        libraryService.recordPlay(user != null ? user.id() : null, request);
    }

    @GetMapping("/me/library")
    @Operation(summary = "Get liked tracks, playlists, and followed artists")
    public LibraryResponse getLibrary(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return libraryService.getLibrary(user.id(), page, size);
    }

    @GetMapping("/me/history")
    @Operation(summary = "Get recently played tracks")
    public PagedResponse<PlayHistoryItemDto> getHistory(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return libraryService.getHistory(user.id(), page, size);
    }

    @GetMapping("/me/player-state")
    @Operation(summary = "Get saved queue, current index, position, and server version")
    public PlayerStateDto getPlayerState(@AuthenticationPrincipal AuthenticatedUser user) {
        return libraryService.getPlayerState(user.id());
    }

    @PutMapping("/me/player-state")
    @Operation(summary = "Save queue and position using optimistic version check (409 on stale baseVersion)")
    public PlayerStateDto updatePlayerState(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody UpdatePlayerStateRequest request
    ) {
        return libraryService.updatePlayerState(user.id(), request);
    }

    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete the authenticated user account and personal data")
    public void deleteAccount(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody DeleteAccountRequest request
    ) {
        libraryService.deleteAccount(user.id(), request.password());
    }
}
