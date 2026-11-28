package com.musicapp.jam.security;

import java.security.Principal;

public record JamPrincipal(
        String participantId,
        String displayName,
        boolean isGuest,
        String scopedJamCode
) implements Principal {
    @Override
    public String getName() {
        return participantId;
    }
}
