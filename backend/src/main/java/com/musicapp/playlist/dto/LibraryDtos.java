package com.musicapp.playlist.dto;

import com.musicapp.catalog.dto.ArtistDto;
import com.musicapp.catalog.dto.TrackDto;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.playlist.model.Playlist;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class LibraryDtos {

    private LibraryDtos() {}

    public record PlaylistSummaryDto(
            UUID id,
            String name,
            String description,
            boolean isPublic,
            long trackCount,
            Instant updatedAt
    ) {
        public static PlaylistSummaryDto from(Playlist playlist, long trackCount) {
            return new PlaylistSummaryDto(
                    playlist.getId(),
                    playlist.getName(),
                    playlist.getDescription(),
                    playlist.isPublic(),
                    trackCount,
                    playlist.getUpdatedAt()
            );
        }
    }

    public record PlaylistDetailDto(
            PlaylistSummaryDto playlist,
            List<TrackDto> tracks
    ) {}

    public record CreatePlaylistRequest(
            @NotBlank(message = "Playlist name is required")
            @Size(min = 1, max = 255)
            String name,
            @Size(max = 2000)
            String description,
            boolean isPublic
    ) {}

    public record UpdatePlaylistRequest(
            @NotBlank(message = "Playlist name is required")
            @Size(min = 1, max = 255)
            String name,
            @Size(max = 2000)
            String description,
            boolean isPublic
    ) {}

    public record AddTrackRequest(
            @NotNull(message = "trackId is required")
            UUID trackId
    ) {}

    public record ReorderTracksRequest(
            @NotEmpty(message = "orderedTrackIds must not be empty")
            List<UUID> orderedTrackIds
    ) {}

    public record RecordPlayRequest(
            @NotNull(message = "trackId is required")
            UUID trackId,
            @Size(max = 120)
            String device
    ) {}

    public record PlayHistoryItemDto(
            UUID id,
            TrackDto track,
            Instant playedAt,
            String device
    ) {}

    public record LibraryResponse(
            PagedResponse<TrackDto> likedTracks,
            PagedResponse<PlaylistSummaryDto> playlists,
            PagedResponse<ArtistDto> followedArtists
    ) {}

    public record PlayerStateDto(
            List<TrackDto> queue,
            int currentIndex,
            double positionSec,
            long version,
            Instant updatedAt
    ) {}

    public record UpdatePlayerStateRequest(
            @NotNull List<UUID> queueTrackIds,
            int currentIndex,
            double positionSec,
            long baseVersion
    ) {}

    public record DeleteAccountRequest(
            @NotBlank(message = "Password is required to delete your account")
            String password
    ) {}
}
