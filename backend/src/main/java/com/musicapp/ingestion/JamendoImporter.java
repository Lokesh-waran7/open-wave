package com.musicapp.ingestion;

import com.fasterxml.jackson.databind.JsonNode;
import com.musicapp.catalog.model.CatalogSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
public class JamendoImporter implements CatalogSourceImporter {

    private static final Logger log = LoggerFactory.getLogger(JamendoImporter.class);
    private static final int JAMENDO_MAX_PAGE_SIZE = 200;

    private final RestClient restClient;
    private final boolean enabled;
    private final String clientId;
    private final int batchSize;
    private final List<String> indianTags;
    private final int pagesPerTag;

    public JamendoImporter(
            RestClient.Builder restClientBuilder,
            boolean enabled,
            String clientId,
            String baseUrl,
            int batchSize
    ) {
        this(restClientBuilder, enabled, clientId, baseUrl, batchSize, "", 0);
    }

    @Autowired
    public JamendoImporter(
            RestClient.Builder restClientBuilder,
            @Value("${app.ingestion.jamendo.enabled:false}") boolean enabled,
            @Value("${app.ingestion.jamendo.client-id:}") String clientId,
            @Value("${app.ingestion.jamendo.base-url:https://api.jamendo.com/v3.0}") String baseUrl,
            @Value("${app.ingestion.jamendo.batch-size:200}") int batchSize,
            @Value("${openwave.ingestion.jamendo.indian-tags:indian,hindi,tamil,bollywood,carnatic,sitar,bhangra,world}") String indianTagsRaw,
            @Value("${openwave.ingestion.jamendo.pages-per-tag:2}") int pagesPerTag
    ) {
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
        this.enabled = enabled;
        this.clientId = clientId;
        this.batchSize = Math.min(Math.max(1, batchSize), JAMENDO_MAX_PAGE_SIZE);
        this.indianTags = parseTags(indianTagsRaw);
        this.pagesPerTag = Math.max(0, pagesPerTag);
    }

    @Override
    public CatalogSource getSource() {
        return CatalogSource.JAMENDO;
    }

    @Override
    public boolean isEnabled() {
        return enabled && clientId != null && !clientId.isBlank();
    }

    @Override
    public List<IngestedTrackData> fetchTracks(int limit) {
        if (!isEnabled()) {
            log.debug("Jamendo ingestion is disabled or missing client_id");
            return List.of();
        }

        Map<String, IngestedTrackData> deduplicated = new LinkedHashMap<>();
        int baselineLimit = Math.min(Math.max(1, limit), batchSize);

        // 1. General popular-tracks baseline (independent of tag-specific queries)
        fetchPage(baselineLimit, 0, null, null, deduplicated);

        // 2. Regional / Indian tag queries across configured pages
        if (pagesPerTag > 0 && !indianTags.isEmpty()) {
            for (String tag : indianTags) {
                for (int page = 0; page < pagesPerTag; page++) {
                    int offset = page * baselineLimit;
                    int rawCount = fetchPage(baselineLimit, offset, tag, tag, deduplicated);
                    if (rawCount < baselineLimit) {
                        break; // Reached last page for this tag
                    }
                }
            }
        }

        log.info("Jamendo ingestion prepared {} unique tracks (baseline limit={}, tags={}, pagesPerTag={})",
                deduplicated.size(), baselineLimit, indianTags.size(), pagesPerTag);
        return new ArrayList<>(deduplicated.values());
    }

    private int fetchPage(
            int limit,
            int offset,
            String tagFilter,
            String fallbackGenreTag,
            Map<String, IngestedTrackData> deduplicated
    ) {
        try {
            JsonNode root = restClient.get()
                    .uri(uriBuilder -> {
                        var builder = uriBuilder
                                .path("/tracks/")
                                .queryParam("client_id", clientId)
                                .queryParam("format", "json")
                                .queryParam("limit", limit)
                                .queryParam("offset", offset)
                                .queryParam("audioformat", "mp32")
                                .queryParam("include", "musicinfo+licenses")
                                .queryParam("order", "popularity_total");
                        if (tagFilter != null && !tagFilter.isBlank()) {
                            builder.queryParam("tags", tagFilter);
                        }
                        return builder.build();
                    })
                    .retrieve()
                    .body(JsonNode.class);

            if (root == null || !root.has("results") || !root.get("results").isArray()) {
                return 0;
            }

            JsonNode results = root.get("results");
            for (JsonNode node : results) {
                IngestedTrackData mapped = mapTrack(node, fallbackGenreTag);
                if (mapped != null) {
                    deduplicated.putIfAbsent(mapped.externalTrackId(), mapped);
                }
            }
            return results.size();
        } catch (Exception ex) {
            log.warn("Jamendo API request failed (tag={}, offset={}): {}",
                    tagFilter != null ? tagFilter : "baseline", offset, ex.getMessage());
            return 0;
        }
    }

    IngestedTrackData mapTrack(JsonNode node) {
        return mapTrack(node, null);
    }

    IngestedTrackData mapTrack(JsonNode node, String fallbackGenreTag) {
        String trackId = text(node, "id");
        String title = text(node, "name");
        String streamUrl = text(node, "audio");
        String rawLicenseUrl = text(node, "license_ccurl");
        String artistId = text(node, "artist_id");
        String artistName = text(node, "artist_name");

        if (isBlank(trackId) || isBlank(title) || isBlank(streamUrl)
                || isBlank(rawLicenseUrl) || isBlank(artistId) || isBlank(artistName)) {
            return null;
        }

        var validatedLicense = LicenseValidator.validate(rawLicenseUrl);
        if (validatedLicense.isEmpty()) {
            log.debug("Skipping Jamendo track {} due to unrecognized license URL: {}", trackId, rawLicenseUrl);
            return null;
        }

        String albumId = text(node, "album_id");
        String albumName = text(node, "album_name");
        String albumImage = text(node, "album_image");
        LocalDate releaseDate = parseDate(text(node, "releasedate"));

        String genre = null;
        JsonNode genresNode = node.path("musicinfo").path("tags").path("genres");
        if (genresNode.isArray() && !genresNode.isEmpty()) {
            String candidate = genresNode.get(0).asText(null);
            if (!isBlank(candidate)) {
                genre = candidate.trim();
            }
        }
        if (isBlank(genre) && !isBlank(fallbackGenreTag)) {
            genre = formatGenreTag(fallbackGenreTag);
        }

        boolean downloadAllowed = node.path("audiodownload_allowed").asBoolean(false);

        return new IngestedTrackData(
                CatalogSource.JAMENDO,
                trackId,
                title,
                node.path("duration").asInt(0),
                genre,
                streamUrl,
                192,
                validatedLicense.get().licenseType(),
                validatedLicense.get().licenseUrl(),
                downloadAllowed,
                artistId,
                artistName,
                null,
                isBlank(albumId) ? null : albumId,
                isBlank(albumName) ? null : albumName,
                isBlank(albumImage) ? null : albumImage,
                releaseDate
        );
    }

    static String inferCreativeCommonsLabel(String licenseUrl) {
        return LicenseValidator.validate(licenseUrl)
                .map(LicenseValidator.ValidatedLicense::licenseType)
                .orElse("License");
    }

    private static List<String> parseTags(String raw) {
        if (isBlank(raw)) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .distinct()
                .toList();
    }

    private static String formatGenreTag(String tag) {
        String trimmed = tag.trim().toLowerCase(Locale.ROOT);
        if (trimmed.isEmpty()) return null;
        return Character.toUpperCase(trimmed.charAt(0)) + trimmed.substring(1);
    }

    private static String text(JsonNode node, String field) {
        JsonNode child = node.get(field);
        return (child != null && !child.isNull()) ? child.asText() : null;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static LocalDate parseDate(String raw) {
        if (isBlank(raw)) return null;
        try {
            return LocalDate.parse(raw);
        } catch (Exception ex) {
            return null;
        }
    }
}
