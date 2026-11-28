package com.musicapp.ingestion;

import com.fasterxml.jackson.databind.JsonNode;
import com.musicapp.catalog.model.CatalogSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Component
public class JamendoImporter implements CatalogSourceImporter {

    private static final Logger log = LoggerFactory.getLogger(JamendoImporter.class);

    private final RestClient restClient;
    private final boolean enabled;
    private final String clientId;
    private final int batchSize;

    public JamendoImporter(
            RestClient.Builder restClientBuilder,
            @Value("${app.ingestion.jamendo.enabled:false}") boolean enabled,
            @Value("${app.ingestion.jamendo.client-id:}") String clientId,
            @Value("${app.ingestion.jamendo.base-url:https://api.jamendo.com/v3.0}") String baseUrl,
            @Value("${app.ingestion.jamendo.batch-size:50}") int batchSize
    ) {
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
        this.enabled = enabled;
        this.clientId = clientId;
        this.batchSize = batchSize;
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

        int effectiveLimit = Math.min(Math.max(1, limit), batchSize);
        JsonNode root = restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tracks/")
                        .queryParam("client_id", clientId)
                        .queryParam("format", "json")
                        .queryParam("limit", effectiveLimit)
                        .queryParam("audioformat", "mp32")
                        .queryParam("include", "musicinfo+licenses")
                        .queryParam("order", "popularity_total")
                        .build())
                .retrieve()
                .body(JsonNode.class);

        if (root == null || !root.has("results") || !root.get("results").isArray()) {
            return List.of();
        }

        List<IngestedTrackData> tracks = new ArrayList<>();
        for (JsonNode node : root.get("results")) {
            IngestedTrackData mapped = mapTrack(node);
            if (mapped != null) {
                tracks.add(mapped);
            }
        }
        return tracks;
    }

    IngestedTrackData mapTrack(JsonNode node) {
        String trackId = text(node, "id");
        String title = text(node, "name");
        String streamUrl = text(node, "audio");
        String licenseUrl = text(node, "license_ccurl");
        String artistId = text(node, "artist_id");
        String artistName = text(node, "artist_name");

        if (isBlank(trackId) || isBlank(title) || isBlank(streamUrl)
                || isBlank(licenseUrl) || isBlank(artistId) || isBlank(artistName)) {
            return null;
        }

        String albumId = text(node, "album_id");
        String albumName = text(node, "album_name");
        String albumImage = text(node, "album_image");
        LocalDate releaseDate = parseDate(text(node, "releasedate"));

        String genre = null;
        JsonNode tags = node.path("musicinfo").path("tags").path("genres");
        if (tags.isArray() && !tags.isEmpty()) {
            genre = tags.get(0).asText(null);
        }

        boolean downloadAllowed = node.path("audiodownload_allowed").asBoolean(false);
        String licenseType = inferCreativeCommonsLabel(licenseUrl);

        return new IngestedTrackData(
                CatalogSource.JAMENDO,
                trackId,
                title,
                node.path("duration").asInt(0),
                genre,
                streamUrl,
                192,
                licenseType,
                licenseUrl,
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
        if (licenseUrl == null || licenseUrl.isBlank()) return "License";
        String lower = licenseUrl.toLowerCase();
        if (lower.contains("/by-nc-nd/") || lower.endsWith("/by-nc-nd")) return "CC BY-NC-ND";
        if (lower.contains("/by-nc-sa/") || lower.endsWith("/by-nc-sa")) return "CC BY-NC-SA";
        if (lower.contains("/by-nc/") || lower.endsWith("/by-nc")) return "CC BY-NC";
        if (lower.contains("/by-nd/") || lower.endsWith("/by-nd")) return "CC BY-ND";
        if (lower.contains("/by-sa/") || lower.endsWith("/by-sa")) return "CC BY-SA";
        if (lower.contains("/by/") || lower.endsWith("/by")) return "CC BY";
        if (lower.contains("/zero/") || lower.contains("/cc0")) return "CC0";
        return "License";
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
