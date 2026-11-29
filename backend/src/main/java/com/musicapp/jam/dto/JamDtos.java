package com.musicapp.jam.dto;

import com.musicapp.catalog.dto.TrackDto;
import com.musicapp.jam.model.JamControlMode;
import com.musicapp.jam.model.JamPlaybackStatus;
import com.musicapp.jam.model.JamStatus;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class JamDtos {

    private JamDtos() {}

    public record JamParticipantDto(
            String participantId,
            String displayName,
            boolean isHost,
            boolean isGuest,
            Instant joinedAt
    ) {}

    public record JamSuggestionDto(
            UUID suggestionId,
            TrackDto track,
            String suggestedByParticipantId,
            String suggestedByName,
            Instant suggestedAt
    ) {}

    public record JamQueueItemDto(
            UUID queueItemId,
            TrackDto track,
            String addedByParticipantId,
            String addedByName,
            Instant addedAt
    ) {}

    public record JamStateDto(
            UUID jamId,
            String code,
            long version,
            UUID trackId,
            TrackDto currentTrack,
            List<JamQueueItemDto> queue,
            JamPlaybackStatus status,
            long positionMs,
            long serverTimeMs,
            String hostId,
            JamControlMode controlMode,
            List<JamParticipantDto> participants,
            List<JamSuggestionDto> suggestions
    ) {}

    public record CreateJamRequest(
            @Size(min = 2, max = 40, message = "Display name must be between 2 and 40 characters")
            String displayName,
            UUID initialTrackId,
            List<UUID> queueTrackIds
    ) {}

    public record JoinJamRequest(
            @Size(min = 2, max = 40, message = "Display name must be between 2 and 40 characters")
            String displayName
    ) {}

    public record JamSessionResponse(
            String code,
            String sharePath,
            String participantId,
            String displayName,
            String guestToken,
            JamStateDto state
    ) {}

    public record JamPreviewResponse(
            String code,
            JamStatus status,
            String hostDisplayName,
            int participantCount,
            String currentTrackTitle,
            String currentTrackArtist
    ) {}

    public record JamEventMessage(
            String type,
            JamStateDto state,
            List<JamParticipantDto> participants,
            String message
    ) {}

    public record JamPlaybackCommand(
            long baseVersion,
            Long positionMs,
            UUID trackId
    ) {}

    public record JamQueueCommand(
            long baseVersion,
            UUID trackId,
            UUID queueItemId,
            List<UUID> orderedQueueItemIds
    ) {}

    public record JamModeCommand(
            long baseVersion,
            JamControlMode controlMode
    ) {}

    public record JamSuggestionActionCommand(
            long baseVersion,
            UUID suggestionId
    ) {}

    public record JamKickCommand(
            String participantId
    ) {}

    public record JamPingMessage(
            String pingId,
            long clientSendMs
    ) {}

    public record JamPongMessage(
            String pingId,
            long clientSendMs,
            long serverTimeMs
    ) {}
}
