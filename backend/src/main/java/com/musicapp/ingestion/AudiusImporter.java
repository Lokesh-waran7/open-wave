package com.musicapp.ingestion;

import com.fasterxml.jackson.databind.JsonNode;
import com.musicapp.catalog.model.CatalogSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.List;

@Component
@ConditionalOnProperty(name = "openwave.ingestion.audius.enabled", havingValue = "true")
public class AudiusImporter implements CatalogSourceImporter {

    private static final Logger log = LoggerFactory.getLogger(AudiusImporter.class);

    private final RestClient restClient;
    private final boolean enabled;
    private final String appName;
    private final String baseUrl;
    private final int batchSize;

    public AudiusImporter(
            RestClient.Builder restClientBuilder,
            @Value("${openwave.ingestion.audius.enabled:false}") boolean enabled,
            @Value("${app.ingestion.audius.app-name:adfree-music-app}") String appName,
            @Value("${app.ingestion.audius.base-url:https://discoveryprovider.audius.co/v1}") String baseUrl,
            @Value("${app.ingestion.audius.batch-size:30}") int batchSize
    ) {
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
        this.enabled = enabled;
        this.appName = appName;
        this.baseUrl = baseUrl;
        this.batchSize = batchSize;
    }

    @Override
    public CatalogSource getSource() {
        return CatalogSource.AUDIUS;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }

    @Override
    public List<IngestedTrackData> fetchTracks(int limit) {
        if (!isEnabled()) {
            log.debug("Audius ingestion is disabled");
            return List.of();
        }

        int effectiveLimit = Math.min(Math.max(1, limit), batchSize);
        JsonNode root = restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/tracks/trending")
                        .queryParam("app_name", appName)
                        .queryParam("limit", effectiveLimit)
                        .build())
                .retrieve()
                .body(JsonNode.class);

        if (root == null || !root.has("data") || !root.get("data").isArray()) {
            return List.of();
        }

        List<IngestedTrackData> tracks = new ArrayList<>();
        for (JsonNode node : root.get("data")) {
            IngestedTrackData mapped = mapTrack(node);
            if (mapped != null) {
                tracks.add(mapped);
            }
        }
        return tracks;
    }

    IngestedTrackData mapTrack(JsonNode node) {
        String trackId = text(node, "id");
        String title = text(node, "title");
        JsonNode user = node.path("user");
        String artistId = text(user, "id");
        String artistName = text(user, "name");

        if (isBlank(trackId) || isBlank(title) || isBlank(artistId) || isBlank(artistName)) {
            return null;
        }

        String streamUrl = baseUrl + "/tracks/" + trackId + "/stream?app_name=" + appName;
        String permalink = text(node, "permalink");
        String licenseUrl = !isBlank(permalink)
                ? "https://audius.co" + permalink
                : "https://audius.co";
        String licenseType = text(node, "license");
        if (isBlank(licenseType)) {
            licenseType = "Audius Open Stream";
        }

        String coverUrl = text(node.path("artwork"), "480x480");
        String avatarUrl = text(user.path("profile_picture"), "480x480");
        String genre = text(node, "genre");

        return new IngestedTrackData(
                CatalogSource.AUDIUS,
                trackId,
                title,
                node.path("duration").asInt(0),
                genre,
                streamUrl,
                320,
                licenseType,
                licenseUrl,
                false,
                artistId,
                artistName,
                avatarUrl,
                null,
                null,
                coverUrl,
                null
        );
    }

    private static String text(JsonNode node, String field) {
        JsonNode child = node.get(field);
        return (child != null && !child.isNull()) ? child.asText() : null;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
