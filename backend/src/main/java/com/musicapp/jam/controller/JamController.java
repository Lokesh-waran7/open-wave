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
            @RequestParam(required = false) String participantId
    ) {
        String id = user != null ? user.id().toString() : participantId;
        if (id != null && !id.isBlank()) {
            jamService.leaveJam(code, id);
        }
    }

    @MessageMapping("/jam.{code}.join")
    public void stompJoin(@DestinationVariable String code, JamPrincipal principal) {
        JamStateDto state = jamService.getSnapshotForPrincipal(code, principal);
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
}
