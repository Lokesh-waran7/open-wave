package com.musicapp.ingestion;

import java.net.URI;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Strict, centralized allowlist validator for Creative Commons and Public Domain license URLs.
 * Rejects missing, arbitrary, or unrecognized licenses and normalizes canonical HTTPS URLs.
 */
public final class LicenseValidator {

    private static final Pattern CC_LICENSE_PATTERN =
            Pattern.compile("^/licenses/(by|by-sa|by-nd|by-nc|by-nc-sa|by-nc-nd)/(\\d+\\.\\d+(?:/[a-z]{2,3})?)(?:/deed\\.[a-z_-]+)?/?$");

    private static final Pattern CC_ZERO_PATTERN =
            Pattern.compile("^/publicdomain/zero/(\\d+\\.\\d+)(?:/deed\\.[a-z_-]+)?/?$");

    private static final Pattern PD_MARK_PATTERN =
            Pattern.compile("^/publicdomain/mark/(\\d+\\.\\d+)(?:/deed\\.[a-z_-]+)?/?$");

    private static final Pattern PD_LEGACY_PATTERN =
            Pattern.compile("^/licenses/publicdomain(?:/deed\\.[a-z_-]+)?/?$");

    private static final Map<String, String> CC_CODE_TO_LABEL = Map.of(
            "by", "CC BY",
            "by-sa", "CC BY-SA",
            "by-nd", "CC BY-ND",
            "by-nc", "CC BY-NC",
            "by-nc-sa", "CC BY-NC-SA",
            "by-nc-nd", "CC BY-NC-ND"
    );

    private LicenseValidator() {
    }

    public record ValidatedLicense(String licenseType, String licenseUrl) {
    }

    public static Optional<ValidatedLicense> validate(String rawLicenseUrl) {
        if (rawLicenseUrl == null || rawLicenseUrl.isBlank()) {
            return Optional.empty();
        }

        URI uri;
        try {
            uri = URI.create(rawLicenseUrl.trim());
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }

        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null) {
            return Optional.empty();
        }

        String normalizedScheme = scheme.toLowerCase();
        if (!"http".equals(normalizedScheme) && !"https".equals(normalizedScheme)) {
            return Optional.empty();
        }

        String normalizedHost = host.toLowerCase();
        if (!"creativecommons.org".equals(normalizedHost) && !"www.creativecommons.org".equals(normalizedHost)) {
            return Optional.empty();
        }

        String path = uri.getPath();
        if (path == null || path.isBlank()) {
            return Optional.empty();
        }
        String normalizedPath = path.toLowerCase();

        Matcher ccMatcher = CC_LICENSE_PATTERN.matcher(normalizedPath);
        if (ccMatcher.matches()) {
            String code = ccMatcher.group(1);
            String version = ccMatcher.group(2);
            String label = CC_CODE_TO_LABEL.get(code);
            if (label != null) {
                return Optional.of(new ValidatedLicense(
                        label,
                        "https://creativecommons.org/licenses/" + code + "/" + version + "/"
                ));
            }
        }

        Matcher zeroMatcher = CC_ZERO_PATTERN.matcher(normalizedPath);
        if (zeroMatcher.matches()) {
            String version = zeroMatcher.group(1);
            return Optional.of(new ValidatedLicense(
                    "CC0",
                    "https://creativecommons.org/publicdomain/zero/" + version + "/"
            ));
        }

        Matcher pdMarkMatcher = PD_MARK_PATTERN.matcher(normalizedPath);
        if (pdMarkMatcher.matches()) {
            String version = pdMarkMatcher.group(1);
            return Optional.of(new ValidatedLicense(
                    "Public Domain",
                    "https://creativecommons.org/publicdomain/mark/" + version + "/"
            ));
        }

        if (PD_LEGACY_PATTERN.matcher(normalizedPath).matches()) {
            return Optional.of(new ValidatedLicense(
                    "Public Domain",
                    "https://creativecommons.org/licenses/publicdomain/"
            ));
        }

        return Optional.empty();
    }
}
