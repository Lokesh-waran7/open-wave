package com.musicapp.auth.controller;

import com.musicapp.auth.dto.AuthDtos.*;
import com.musicapp.auth.service.AuthService;
import com.musicapp.common.config.OriginValidator;
import com.musicapp.common.exception.ForbiddenException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.Arrays;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication", description = "Register, login, refresh, and logout endpoints")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);

    public static final String REFRESH_COOKIE_NAME = "refresh_token";
    public static final String CLIENT_TYPE_HEADER = "X-Client-Type";
    public static final String CSRF_HEADER_NAME = "X-Requested-With";
    public static final String CSRF_HEADER_VALUE = "OpenWave";

    private final AuthService authService;
    private final OriginValidator originValidator;
    private final long refreshTtlSeconds;
    private final boolean cookieSecure;
    private final String cookieSameSite;

    @org.springframework.beans.factory.annotation.Autowired
    public AuthController(
            AuthService authService,
            OriginValidator originValidator,
            @Value("${app.jwt.refresh-ttl-seconds:2592000}") long refreshTtlSeconds,
            @Value("${app.jwt.cookie-secure:false}") boolean cookieSecure,
            @Value("${app.jwt.cookie-same-site:Lax}") String cookieSameSite
    ) {
        this.authService = authService;
        this.originValidator = originValidator;
        this.refreshTtlSeconds = refreshTtlSeconds;
        this.cookieSecure = cookieSecure;
        this.cookieSameSite = (cookieSameSite == null || cookieSameSite.isBlank()) ? "Lax" : cookieSameSite.trim();
    }

    public AuthController(
            AuthService authService,
            OriginValidator originValidator,
            long refreshTtlSeconds,
            boolean cookieSecure
    ) {
        this(authService, originValidator, refreshTtlSeconds, cookieSecure, "Lax");
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Register a new listener account")
    public AuthResponse register(
            @Valid @RequestBody RegisterRequest request,
            @RequestHeader(value = CLIENT_TYPE_HEADER, required = false) String clientType,
            HttpServletResponse response
    ) {
        AuthTokensResult result = authService.register(request);
        return formatResponse(result, isNativeClient(clientType), response);
    }

    @PostMapping("/login")
    @Operation(summary = "Log in with email and password")
    public AuthResponse login(
            @Valid @RequestBody LoginRequest request,
            @RequestHeader(value = CLIENT_TYPE_HEADER, required = false) String clientType,
            HttpServletResponse response
    ) {
        AuthTokensResult result = authService.login(request);
        return formatResponse(result, isNativeClient(clientType), response);
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate refresh token and issue a new access token")
    public AuthResponse refresh(
            @RequestBody(required = false) RefreshRequest body,
            @RequestHeader(value = CLIENT_TYPE_HEADER, required = false) String clientType,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        boolean nativeClient = isNativeClient(clientType);
        if (!nativeClient) {
            enforceCookieCsrf(request);
        }

        String rawRefresh = nativeClient
                ? (body != null ? body.refreshToken() : null)
                : extractCookie(request, REFRESH_COOKIE_NAME);

        AuthTokensResult result = authService.refresh(rawRefresh);
        return formatResponse(result, nativeClient, response);
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke the active refresh token family")
    public ResponseEntity<Void> logout(
            @RequestBody(required = false) RefreshRequest body,
            @RequestHeader(value = CLIENT_TYPE_HEADER, required = false) String clientType,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        boolean nativeClient = isNativeClient(clientType);
        if (!nativeClient) {
            enforceCookieCsrf(request);
        }

        String rawRefresh = nativeClient
                ? (body != null ? body.refreshToken() : null)
                : extractCookie(request, REFRESH_COOKIE_NAME);

        authService.logout(rawRefresh);

        if (!nativeClient) {
            ResponseCookie cleared = ResponseCookie.from(REFRESH_COOKIE_NAME, "")
                    .httpOnly(true)
                    .secure(cookieSecure)
                    .sameSite(cookieSameSite)
                    .path("/api/v1/auth")
                    .maxAge(0)
                    .build();
            response.addHeader(HttpHeaders.SET_COOKIE, cleared.toString());
        }
        return ResponseEntity.noContent().build();
    }

    private AuthResponse formatResponse(AuthTokensResult result, boolean nativeClient, HttpServletResponse response) {
        if (nativeClient) {
            return new AuthResponse(result.accessToken(), result.expiresInSeconds(), result.rawRefreshToken(), result.user());
        }
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, result.rawRefreshToken())
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path("/api/v1/auth")
                .maxAge(refreshTtlSeconds)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        return new AuthResponse(result.accessToken(), result.expiresInSeconds(), null, result.user());
    }

    private void enforceCookieCsrf(HttpServletRequest request) {
        String customHeader = request.getHeader(CSRF_HEADER_NAME);
        if (!CSRF_HEADER_VALUE.equals(customHeader)) {
            log.warn("CSRF rejection on {} {}: missing X-Requested-With header", request.getMethod(), request.getRequestURI());
            throw new ForbiddenException("missing X-Requested-With header");
        }
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank() && !originValidator.isAllowedOrigin(origin)) {
            log.warn("Origin rejection on {} {}: origin not allowed ({})", request.getMethod(), request.getRequestURI(), origin);
            throw new ForbiddenException("origin not allowed");
        }
        String referer = request.getHeader("Referer");
        if ((origin == null || origin.isBlank()) && referer != null && !referer.isBlank()) {
            try {
                URI uri = URI.create(referer);
                String refOrigin = uri.getScheme() + "://" + uri.getAuthority();
                if (!originValidator.isAllowedOrigin(refOrigin)) {
                    log.warn("Referer rejection on {} {}: origin not allowed ({})", request.getMethod(), request.getRequestURI(), refOrigin);
                    throw new ForbiddenException("origin not allowed");
                }
            } catch (IllegalArgumentException ex) {
                log.warn("Referer rejection on {} {}: malformed referer", request.getMethod(), request.getRequestURI());
                throw new ForbiddenException("origin not allowed");
            }
        }
    }

    private static boolean isNativeClient(String clientType) {
        return "native".equalsIgnoreCase(clientType);
    }

    private static String extractCookie(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        return Arrays.stream(cookies)
                .filter(c -> name.equals(c.getName()))
                .map(Cookie::getValue)
                .findFirst()
                .orElse(null);
    }
}
