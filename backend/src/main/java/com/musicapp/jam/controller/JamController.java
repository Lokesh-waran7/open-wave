package com.musicapp.jam.controller;

import com.musicapp.auth.security.AuthenticatedUser;
import com.musicapp.jam.dto.JamDtos.*;
import com.musicapp.jam.security.JamPrincipal;
import com.musicapp.jam.service.JamService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/jams")
@Tag(name = "Jam", description = "Create, preview, join, and leave synchronized listening sessions")
public class JamController {

    private final JamService jamService;
    private final SimpMessagingTemplate messagingTemplate;

    public JamController(JamService jamService, SimpMessagingTemplate messagingTemplate) {
        this.jamService = jamService;
        this.messagingTemplate = messagingTemplate;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Start a new Jam session")
    public JamSessionResponse create(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody(required = false) CreateJamRequest request
    ) {
        return jamService.createJam(user, request);
    }

    @GetMapping("/{code}")
    @Operation(summary = "Preview a Jam session before joining")
    public JamPreviewResponse preview(@PathVariable String code) {
        return jamService.getPreview(code);
    }

    @PostMapping("/{code}/join")
    @Operation(summary = "Join an active Jam session as a logged-in user or guest")
    public JamSessionResponse join(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody(required = false) JoinJamRequest request
    ) {
        return jamService.joinJam(code, user, request);
    }

    @PostMapping("/{code}/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Leave a Jam session")
    public void leave(
            @PathVariable String code,
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        if (user != null) {
            jamService.leaveJam(code, user.id().toString());
            return;
        }
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7).trim();
            jamService.leaveWithGuestToken(code, token);
        }
    }

    @MessageMapping("/jam.{code}.join")
    public void stompJoin(@DestinationVariable String code, JamPrincipal principal) {
        JamStateDto state = jamService.handleStompJoin(code, principal);
        messagingTemplate.convertAndSend(
                "/topic/jam/" + JamService.normalizeCode(code),
                new JamEventMessage("jam.state", state, state.participants(), null)
        );
    }

    @MessageMapping("/jam.{code}.leave")
    public void stompLeave(@DestinationVariable String code, JamPrincipal principal) {
        if (principal != null) {
            jamService.leaveJam(code, principal.participantId());
        }
    }

    @MessageMapping("/jam.{code}.play")
    public void stompPlay(@DestinationVariable String code, JamPrincipal principal, JamPlaybackCommand cmd) {
        long base = cmd != null ? cmd.baseVersion() : 0;
        jamService.play(code, principal, base, cmd != null ? cmd.positionMs() : null);
    }

    @MessageMapping("/jam.{code}.pause")
    public void stompPause(@DestinationVariable String code, JamPrincipal principal, JamPlaybackCommand cmd) {
        long base = cmd != null ? cmd.baseVersion() : 0;
        jamService.pause(code, principal, base, cmd != null ? cmd.positionMs() : null);
    }

    @MessageMapping("/jam.{code}.seek")
    public void stompSeek(@DestinationVariable String code, JamPrincipal principal, JamPlaybackCommand cmd) {
        long base = cmd != null ? cmd.baseVersion() : 0;
        long pos = cmd != null && cmd.positionMs() != null ? cmd.positionMs() : 0;
        jamService.seek(code, principal, base, pos);
    }

    @MessageMapping("/jam.{code}.setTrack")
    public void stompSetTrack(@DestinationVariable String code, JamPrincipal principal, JamPlaybackCommand cmd) {
        if (cmd != null && cmd.trackId() != null) {
            jamService.setTrack(code, principal, cmd.baseVersion(), cmd.trackId());
        }
    }

    @MessageMapping("/jam.{code}.next")
    public void stompNext(@DestinationVariable String code, JamPrincipal principal, JamPlaybackCommand cmd) {
        jamService.next(code, principal, cmd != null ? cmd.baseVersion() : 0);
    }

    @MessageMapping("/jam.{code}.previous")
    public void stompPrevious(@DestinationVariable String code, JamPrincipal principal, JamPlaybackCommand cmd) {
        jamService.previous(code, principal, cmd != null ? cmd.baseVersion() : 0);
    }

    @MessageMapping("/jam.{code}.queue.add")
    public void stompQueueAdd(@DestinationVariable String code, JamPrincipal principal, JamQueueCommand cmd) {
        if (cmd != null && cmd.trackId() != null) {
            jamService.addToQueue(code, principal, cmd.baseVersion(), cmd.trackId());
        }
    }

    @MessageMapping("/jam.{code}.queue.remove")
    public void stompQueueRemove(@DestinationVariable String code, JamPrincipal principal, JamQueueCommand cmd) {
        if (cmd != null && cmd.queueItemId() != null) {
            jamService.removeFromQueue(code, principal, cmd.baseVersion(), cmd.queueItemId());
        }
    }

    @MessageMapping("/jam.{code}.queue.reorder")
    public void stompQueueReorder(@DestinationVariable String code, JamPrincipal principal, JamQueueCommand cmd) {
        if (cmd != null && cmd.orderedQueueItemIds() != null) {
            jamService.reorderQueue(code, principal, cmd.baseVersion(), cmd.orderedQueueItemIds());
        }
    }

    @MessageMapping("/jam.{code}.queue.clear")
    public void stompQueueClear(@DestinationVariable String code, JamPrincipal principal, JamQueueCommand cmd) {
        long baseVersion = cmd != null ? cmd.baseVersion() : 0L;
        jamService.clearQueue(code, principal, baseVersion);
    }

    @MessageMapping("/jam.{code}.mode")
    public void stompChangeMode(@DestinationVariable String code, JamPrincipal principal, JamModeCommand cmd) {
        if (cmd != null && cmd.controlMode() != null) {
            jamService.changeControlMode(code, principal, cmd.baseVersion(), cmd.controlMode());
        }
    }

    @MessageMapping("/jam.{code}.suggest")
    public void stompSuggest(@DestinationVariable String code, JamPrincipal principal, JamQueueCommand cmd) {
        if (cmd != null && cmd.trackId() != null) {
            jamService.suggestTrack(code, principal, cmd.trackId());
        }
    }

    @MessageMapping("/jam.{code}.suggest.approve")
    public void stompApproveSuggestion(@DestinationVariable String code, JamPrincipal principal, JamSuggestionActionCommand cmd) {
        if (cmd != null && cmd.suggestionId() != null) {
            jamService.approveSuggestion(code, principal, cmd.baseVersion(), cmd.suggestionId());
        }
    }

    @MessageMapping("/jam.{code}.suggest.reject")
    public void stompRejectSuggestion(@DestinationVariable String code, JamPrincipal principal, JamSuggestionActionCommand cmd) {
        if (cmd != null && cmd.suggestionId() != null) {
            jamService.rejectSuggestion(code, principal, cmd.baseVersion(), cmd.suggestionId());
        }
    }

    @MessageMapping("/jam.{code}.kick")
    public void stompKick(@DestinationVariable String code, JamPrincipal principal, JamKickCommand cmd) {
        if (cmd != null && cmd.participantId() != null && !cmd.participantId().isBlank()) {
            jamService.removeParticipant(code, principal, cmd.participantId());
        }
    }

    @MessageMapping("/jam.{code}.end")
    public void stompEnd(@DestinationVariable String code, JamPrincipal principal) {
        jamService.endJam(code, principal);
    }

    @MessageMapping("/jam.{code}.ping")
    @SendToUser("/queue/pong")
    public JamPongMessage stompPing(@DestinationVariable String code, JamPrincipal principal, JamPingMessage ping) {
        jamService.getSnapshotForPrincipal(code, principal);
        long clientSendMs = ping != null ? ping.clientSendMs() : 0L;
        String pingId = ping != null ? ping.pingId() : "";
        return new JamPongMessage(pingId, clientSendMs, System.currentTimeMillis());
    }
}
