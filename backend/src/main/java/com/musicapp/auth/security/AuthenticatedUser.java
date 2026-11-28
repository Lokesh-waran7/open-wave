package com.musicapp.auth.security;

import com.musicapp.auth.model.UserRole;

import java.util.UUID;

public record AuthenticatedUser(
        UUID id,
        String email,
        UserRole role
) {
}
