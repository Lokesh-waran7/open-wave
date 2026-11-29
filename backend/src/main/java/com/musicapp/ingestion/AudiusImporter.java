package com.musicapp.ingestion;

import com.fasterxml.jackson.databind.JsonNode;
import com.musicapp.catalog.model.CatalogSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
@ConditionalOnProperty(name = "openwave.ingestion.audius.enabled", havingValue = "true")
public class AudiusImporter implements CatalogSourceImporter {

    private static final Logger log = LoggerFactory.getLogger(AudiusImporter.class);

    private final RestClient restClient;
    private final boolean enabled;
    private final String appName;
    private final String baseUrl;
    private final int batchSize;
    private final boolean tamilEnabled;
    private final String tamilQuery;

    public AudiusImporter(
            RestClient.Builder restClientBuilder,
            boolean enabled,
            String appName,
            String baseUrl,
            int batchSize
    ) {
        this(restClientBuilder, enabled, appName, baseUrl, batchSize, false, "tamil");
    }

    @Autowired
    public AudiusImporter(
            RestClient.Builder restClientBuilder,
            @Value("${openwave.ingestion.audius.enabled:false}") boolean enabled,
            @Value("${app.ingestion.audius.app-name:adfree-music-app}") String appName,
            @Value("${app.ingestion.audius.base-url:https://discoveryprovider.audius.co/v1}") String baseUrl,
            @Value("${app.ingestion.audius.batch-size:30}") int batchSize,
            @Value("${openwave.ingestion.audius.tamil-enabled:false}") boolean tamilEnabled,
            @Value("${openwave.ingestion.audius.tamil-query:tamil}") String tamilQuery
    ) {
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
        this.enabled = enabled;
        this.appName = appName;
        this.baseUrl = baseUrl;
        this.batchSize = batchSize;
        this.tamilEnabled = tamilEnabled;
        this.tamilQuery = tamilQuery;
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

        Map<String, IngestedTrackData> deduplicated = new LinkedHashMap<>();
        int effectiveLimit = Math.min(Math.max(1, limit), batchSize);

        fetchEndpoint("/tracks/trending", null, effectiveLimit, null, deduplicated);

        if (tamilEnabled && tamilQuery != null && !tamilQuery.isBlank()) {
            fetchEndpoint("/tracks/search", tamilQuery.trim(), effectiveLimit, "Tamil", deduplicated);
        }

        return new ArrayList<>(deduplicated.values());
    }

    private void fetchEndpoint(
            String path,
            String query,
            int limit,
            String defaultLanguage,
            Map<String, IngestedTrackData> deduplicated
    ) {
        try {
            JsonNode root = restClient.get()
                    .uri(uriBuilder -> {
                        var builder = uriBuilder
                                .path(path)
                                .queryParam("app_name", appName)
                                .queryParam("limit", limit);
                        if (query != null) {
                            builder.queryParam("query", query);
                        }
                        return builder.build();
                    })
                    .retrieve()
                    .body(JsonNode.class);

            if (root == null || !root.has("data") || !root.get("data").isArray()) {
                return;
            }
            for (JsonNode node : root.get("data")) {
                IngestedTrackData mapped = mapTrack(node, defaultLanguage);
                if (mapped != null) {
                    deduplicated.putIfAbsent(mapped.externalTrackId(), mapped);
                }
            }
        } catch (Exception ex) {
            log.warn("Audius request failed (path={}): {}", path, ex.getMessage());
        }
    }

    IngestedTrackData mapTrack(JsonNode node) {
        return mapTrack(node, null);
    }

    IngestedTrackData mapTrack(JsonNode node, String defaultLanguage) {
        String trackId = text(node, "id");
        String title = text(node, "title");
        JsonNode user = node.path("user");
        String artistId = text(user, "id");
        String artistName = text(user, "name");

        if (isBlank(trackId) || isBlank(title) || isBlank(artistId) || isBlank(artistName)) {
            return null;
        }

        String rawLicense = text(node, "license");
        var validated = LicenseValidator.validate(rawLicense);
        if (validated.isEmpty()) {
            log.debug("Skipping Audius track {} without validated CC/PD license URL: {}", trackId, rawLicense);
            return null;
        }

        String streamUrl = baseUrl + "/tracks/" + trackId + "/stream?app_name=" + appName;
        String coverUrl = text(node.path("artwork"), "480x480");
        String avatarUrl = text(user.path("profile_picture"), "480x480");
        String genre = text(node, "genre");

        return new IngestedTrackData(
                CatalogSource.AUDIUS,
                trackId,
                title,
                node.path("duration").asInt(0),
                genre,
                defaultLanguage,
                streamUrl,
                320,
                validated.get().licenseType(),
                validated.get().licenseUrl(),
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
