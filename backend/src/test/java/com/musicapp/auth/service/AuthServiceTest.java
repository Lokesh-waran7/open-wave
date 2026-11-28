package com.musicapp.auth.service;

import com.musicapp.auth.dto.AuthDtos.LoginRequest;
import com.musicapp.auth.dto.AuthDtos.RegisterRequest;
import com.musicapp.auth.model.RefreshToken;
import com.musicapp.auth.model.User;
import com.musicapp.auth.model.UserRole;
import com.musicapp.auth.repository.RefreshTokenRepository;
import com.musicapp.auth.repository.UserRepository;
import com.musicapp.common.exception.TooManyRequestsException;
import com.musicapp.common.exception.UnauthorizedException;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private LoginThrottleService loginThrottleService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        jwtService = new JwtService("test-only-64-byte-hmac-sha-secret-key-for-unit-and-integration-tests-123456", 900);
        loginThrottleService = new LoginThrottleService();
        authService = new AuthService(
                userRepository,
                refreshTokenRepository,
                passwordEncoder,
                jwtService,
                loginThrottleService,
                2592000,
                20
        );
    }

    @Test
    void register_rejectsPasswordOver72Bytes() {
        String overLong = "a1".repeat(37); // 74 bytes
        assertThatThrownBy(() -> authService.register(new RegisterRequest("user@example.com", overLong, "Tester")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("72 bytes");
    }

    @Test
    void login_throttlesAfterFiveFailedAttempts() {
        when(userRepository.findByEmailIgnoreCase("victim@example.com")).thenReturn(Optional.empty());

        for (int i = 0; i < 5; i++) {
            assertThatThrownBy(() -> authService.login(new LoginRequest("victim@example.com", "WrongPass1")))
                    .isInstanceOf(UnauthorizedException.class)
                    .hasMessage("Invalid email or password");
        }

        assertThatThrownBy(() -> authService.login(new LoginRequest("victim@example.com", "WrongPass1")))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    void jwtService_rejectsExpiredAccessToken() {
        JwtService shortLived = new JwtService("test-only-64-byte-hmac-sha-secret-key-for-unit-and-integration-tests-123456", -5);
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("exp@example.com");
        user.setRole(UserRole.LISTENER);

        String expired = shortLived.generateAccessToken(user);

        assertThatThrownBy(() -> jwtService.parseAccessToken(expired))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void refresh_allowsConcurrentGraceWindowAndRevokesFamilyOutsideGrace() {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("race@example.com");
        user.setDisplayName("Race Tester");
        user.setRole(UserRole.LISTENER);

        UUID familyId = UUID.randomUUID();
        String rawToken = "sample-raw-refresh-token";
        String hash = AuthService.sha256Hex(rawToken);

        RefreshToken withinGrace = new RefreshToken();
        withinGrace.setUser(user);
        withinGrace.setFamilyId(familyId);
        withinGrace.setTokenHash(hash);
        withinGrace.setExpiresAt(Instant.now().plusSeconds(3600));
        withinGrace.setRevokedAt(Instant.now().minusSeconds(2));
        withinGrace.setGraceUntil(Instant.now().plusSeconds(18));

        when(refreshTokenRepository.findByTokenHash(hash)).thenReturn(Optional.of(withinGrace));
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        var graceResult = authService.refresh(rawToken);
        assertThat(graceResult.accessToken()).isNotBlank();
        verify(refreshTokenRepository, never()).revokeFamily(any(), any());

        // Now outside grace window -> must revoke family and throw
        withinGrace.setGraceUntil(Instant.now().minusSeconds(1));
        assertThatThrownBy(() -> authService.refresh(rawToken))
                .isInstanceOf(UnauthorizedException.class);
        verify(refreshTokenRepository).revokeFamily(eq(familyId), any(Instant.class));
    }
}
