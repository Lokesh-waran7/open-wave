package com.musicapp.auth.service;

import com.musicapp.auth.dto.AuthDtos.*;
import com.musicapp.auth.model.RefreshToken;
import com.musicapp.auth.model.User;
import com.musicapp.auth.model.UserRole;
import com.musicapp.auth.repository.RefreshTokenRepository;
import com.musicapp.auth.repository.UserRepository;
import com.musicapp.common.exception.TooManyRequestsException;
import com.musicapp.common.exception.UnauthorizedException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

@Service
public class AuthService {

    private static final int MIN_PASSWORD_CHARS = 8;
    private static final int MAX_PASSWORD_BYTES = 72;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginThrottleService loginThrottleService;
    private final long refreshTtlSeconds;
    private final long refreshGraceSeconds;

    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            LoginThrottleService loginThrottleService,
            @Value("${app.jwt.refresh-ttl-seconds:2592000}") long refreshTtlSeconds,
            @Value("${app.jwt.refresh-grace-seconds:20}") long refreshGraceSeconds
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.loginThrottleService = loginThrottleService;
        this.refreshTtlSeconds = refreshTtlSeconds;
        this.refreshGraceSeconds = refreshGraceSeconds;
    }

    @Transactional
    public AuthTokensResult register(RegisterRequest request) {
        String email = request.email().trim().toLowerCase();
        validatePasswordStrength(request.password());

        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new IllegalArgumentException("An account with this email already exists");
        }

        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setDisplayName(request.displayName().trim());
        user.setRole(UserRole.LISTENER);
        user = userRepository.save(user);

        return issueSession(user, UUID.randomUUID());
    }

    @Transactional
    public AuthTokensResult login(LoginRequest request) {
        String email = request.email().trim().toLowerCase();
        if (loginThrottleService.isBlocked(email)) {
            throw new TooManyRequestsException("Too many failed login attempts. Please try again later.");
        }

        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            loginThrottleService.recordFailure(email);
            throw new UnauthorizedException("Invalid email or password");
        }

        loginThrottleService.clear(email);
        return issueSession(user, UUID.randomUUID());
    }

    @Transactional(noRollbackFor = UnauthorizedException.class)
    public AuthTokensResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new UnauthorizedException("Missing refresh token");
        }

        String hash = sha256Hex(rawRefreshToken);
        RefreshToken token = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new UnauthorizedException("Invalid refresh token"));

        Instant now = Instant.now();
        if (token.getExpiresAt().isBefore(now)) {
            refreshTokenRepository.revokeFamily(token.getFamilyId(), now);
            throw new UnauthorizedException("Refresh token expired");
        }

        if (token.getRevokedAt() != null) {
            // Grace window allows concurrent tab/request retries for a short window after rotation.
            if (token.getGraceUntil() != null && !now.isAfter(token.getGraceUntil())) {
                return issueSession(token.getUser(), token.getFamilyId());
            }
            // Reuse outside the grace window indicates token theft: revoke the entire family.
            refreshTokenRepository.revokeFamily(token.getFamilyId(), now);
            throw new UnauthorizedException("Refresh token has been revoked");
        }

        token.setRevokedAt(now);
        token.setGraceUntil(now.plusSeconds(refreshGraceSeconds));
        refreshTokenRepository.save(token);

        return issueSession(token.getUser(), token.getFamilyId());
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String hash = sha256Hex(rawRefreshToken);
        refreshTokenRepository.findByTokenHash(hash).ifPresent(token ->
                refreshTokenRepository.revokeFamily(token.getFamilyId(), Instant.now())
        );
    }

    private AuthTokensResult issueSession(User user, UUID familyId) {
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefresh = generateOpaqueToken();

        RefreshToken refreshEntity = new RefreshToken();
        refreshEntity.setUser(user);
        refreshEntity.setFamilyId(familyId);
        refreshEntity.setTokenHash(sha256Hex(rawRefresh));
        refreshEntity.setExpiresAt(Instant.now().plusSeconds(refreshTtlSeconds));
        refreshTokenRepository.save(refreshEntity);

        return new AuthTokensResult(
                accessToken,
                jwtService.getAccessTtlSeconds(),
                rawRefresh,
                AuthUserDto.from(user)
        );
    }

    static void validatePasswordStrength(String password) {
        if (password == null || password.length() < MIN_PASSWORD_CHARS) {
            throw new IllegalArgumentException("Password must be at least 8 characters long");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new IllegalArgumentException("Password must not exceed 72 bytes");
        }
        boolean hasLetter = password.chars().anyMatch(Character::isLetter);
        boolean hasDigit = password.chars().anyMatch(Character::isDigit);
        if (!hasLetter || !hasDigit) {
            throw new IllegalArgumentException("Password must include at least one letter and one number");
        }
    }

    private static String generateOpaqueToken() {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
