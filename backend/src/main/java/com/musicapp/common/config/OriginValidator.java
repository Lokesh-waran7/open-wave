package com.musicapp.common.config;

import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;

import java.net.URI;
import java.util.*;

/**
 * Centralized origin validator for REST CORS, cookie CSRF checks, and Jam WebSocket/STOMP handshakes.
 * Wildcards are never accepted. Private RFC1918 LAN origins (ports 5173/4173) are only permitted
 * when BOTH the "dev" Spring profile is active AND openwave.dev.allow-private-lan-origins=true.
 */
public class OriginValidator {

    private static final Set<Integer> ALLOWED_DEV_LAN_PORTS = Set.of(5173, 4173);

    private final Set<String> explicitAllowedOrigins;
    private final boolean privateLanAllowed;

    public OriginValidator(String allowedOriginsRaw, boolean devProfileActive, boolean allowPrivateLanOrigins) {
        this.explicitAllowedOrigins = parseExplicitOrigins(allowedOriginsRaw);
        this.privateLanAllowed = devProfileActive && allowPrivateLanOrigins;
    }

    public OriginValidator(
            String allowedOriginsRaw,
            boolean allowPrivateLanOrigins,
            Environment environment
    ) {
        this(
                allowedOriginsRaw,
                environment != null && environment.acceptsProfiles(Profiles.of("dev")),
                allowPrivateLanOrigins
        );
    }

    public boolean isPrivateLanAllowed() {
        return privateLanAllowed;
    }

    public boolean isAllowedOrigin(String origin) {
        if (origin == null || origin.isBlank() || "*".equals(origin.trim())) {
            return false;
        }
        String trimmed = origin.trim();
        if (explicitAllowedOrigins.contains(trimmed)) {
            return true;
        }
        return privateLanAllowed && isPrivateLanDevOrigin(trimmed);
    }

    /**
     * Returns explicit origins and, only when private LAN mode is active in dev,
     * concrete RFC1918 patterns on ports 5173 and 4173 (never a bare wildcard).
     */
    public String[] getAllowedOriginPatterns() {
        List<String> patterns = new ArrayList<>(explicitAllowedOrigins);
        if (privateLanAllowed) {
            for (int port : ALLOWED_DEV_LAN_PORTS) {
                patterns.add("http://192.168.*.*:" + port);
                patterns.add("http://10.*.*.*:" + port);
                for (int secondOctet = 16; secondOctet <= 31; secondOctet++) {
                    patterns.add("http://172." + secondOctet + ".*.*:" + port);
                }
            }
        }
        return patterns.toArray(String[]::new);
    }

    static boolean isPrivateLanDevOrigin(String origin) {
        URI uri;
        try {
            uri = URI.create(origin);
        } catch (IllegalArgumentException ex) {
            return false;
        }
        if (!"http".equalsIgnoreCase(uri.getScheme())) {
            return false;
        }
        if (uri.getRawUserInfo() != null || (uri.getRawPath() != null && !uri.getRawPath().isEmpty())
                || uri.getRawQuery() != null || uri.getRawFragment() != null) {
            return false;
        }
        int port = uri.getPort();
        if (!ALLOWED_DEV_LAN_PORTS.contains(port)) {
            return false;
        }
        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            return false;
        }
        return isRfc1918Ipv4(host);
    }

    private static boolean isRfc1918Ipv4(String host) {
        String[] parts = host.split("\\.", -1);
        if (parts.length != 4) {
            return false;
        }
        int[] octets = new int[4];
        for (int i = 0; i < 4; i++) {
            if (parts[i].isEmpty() || parts[i].length() > 3) {
                return false;
            }
            try {
                int val = Integer.parseInt(parts[i]);
                if (val < 0 || val > 255) {
                    return false;
                }
                octets[i] = val;
            } catch (NumberFormatException ex) {
                return false;
            }
        }
        if (octets[0] == 10) return true;
        if (octets[0] == 192 && octets[1] == 168) return true;
        return octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31;
    }

    private static Set<String> parseExplicitOrigins(String raw) {
        if (raw == null || raw.isBlank()) {
            return Set.of();
        }
        Set<String> set = new LinkedHashSet<>();
        for (String part : raw.split(",")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty() && !trimmed.contains("*")) {
                set.add(trimmed);
            }
        }
        return Set.copyOf(set);
    }
}
