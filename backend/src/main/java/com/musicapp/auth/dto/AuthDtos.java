package com.musicapp.auth.dto;

import com.musicapp.auth.model.User;
import com.musicapp.auth.model.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Invalid email format")
            @Size(max = 255)
            String email,

            @NotBlank(message = "Password is required")
            String password,

            @NotBlank(message = "Display name is required")
            @Size(min = 2, max = 120, message = "Display name must be between 2 and 120 characters")
            String displayName
    ) {}

    public record LoginRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Invalid email format")
            String email,

            @NotBlank(message = "Password is required")
            String password
    ) {}

    public record RefreshRequest(
            String refreshToken
    ) {}

    public record AuthUserDto(
            UUID id,
            String email,
            String displayName,
            UserRole role
    ) {
        public static AuthUserDto from(User user) {
            return new AuthUserDto(user.getId(), user.getEmail(), user.getDisplayName(), user.getRole());
        }
    }

    public record AuthResponse(
            String accessToken,
            long expiresInSeconds,
            String refreshToken,
            AuthUserDto user
    ) {}

    public record AuthTokensResult(
            String accessToken,
            long expiresInSeconds,
            String rawRefreshToken,
            AuthUserDto user
    ) {}
}
