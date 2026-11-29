package com.musicapp.ingestion;

import com.fasterxml.jackson.databind.JsonNode;
import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.ContentType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;

@Component
@ConditionalOnProperty(name = "openwave.ingestion.internet-archive.enabled", havingValue = "true", matchIfMissing = true)
public class InternetArchiveImporter implements CatalogSourceImporter {

    private static final Logger log = LoggerFactory.getLogger(InternetArchiveImporter.class);

    static final String BASE_FILTER =
            "mediatype:(audio) AND format:(VBR MP3 OR MP3) AND -access-restricted-item:(true) AND licenseurl:[* TO *]";

    static final List<DiscoveryQuery> DISCOVERY_QUERIES = List.of(
            new DiscoveryQuery("Tamil", BASE_FILTER + " AND (language:(tam) OR subject:(tamil) OR title:(tamil))"),
            new DiscoveryQuery("Carnatic", BASE_FILTER + " AND (subject:(carnatic) OR title:(carnatic))"),
            new DiscoveryQuery("Hindustani", BASE_FILTER + " AND (subject:(hindustani) OR title:(hindustani))"),
            new DiscoveryQuery("Devotional/Folk/Classical", BASE_FILTER
                    + " AND (language:(tam) OR language:(hin) OR subject:(indian music) OR subject:(hindi) OR subject:(tamil))"
                    + " AND (subject:(devotional) OR subject:(folk) OR subject:(classical) OR subject:(bhajan) OR title:(devotional) OR title:(folk))"),
            new DiscoveryQuery("Indian", BASE_FILTER
                    + " AND (language:(tam) OR language:(hin) OR subject:(tamil) OR subject:(hindi) OR subject:(carnatic) OR subject:(hindustani) OR subject:(indian music))")
    );

    private static final int MIN_DURATION_SECONDS = 30;
    private static final int MAX_EXTERNAL_ID_LENGTH = 255;
    private static final Set<String> ACCEPTED_MP3_FORMATS = Set.of("MP3", "VBR MP3");
    private static final String DEFAULT_USER_AGENT = "OpenWave/1.0 (+https://github.com/Lokesh-waran7/open-wave)";

    private final RestClient restClient;
    private final boolean enabled;
    private final String baseUrl;
    private final int maxItems;
    private final int maxTracks;
    private final int maxTracksPerItem;
    private final int rowsPerPage;
    private final long requestDelayMs;
    private final Set<String> denylist;
    private final List<String> denylistPrefixes;
    private final boolean allowlistFirst;
    private final Set<String> allowedIdentifiers;
    private final Set<String> allowedUploaders;
    private final Set<String> allowedCollections;

    public InternetArchiveImporter(
            RestClient.Builder restClientBuilder,
            boolean enabled,
            String baseUrl,
            int maxItems,
            int rowsPerPage
    ) {
        this(restClientBuilder, enabled, baseUrl, maxItems, 500, 10, rowsPerPage, DEFAULT_USER_AGENT, 0L, "", "", false, "", "", "");
    }

    public InternetArchiveImporter(
            RestClient.Builder restClientBuilder,
            boolean enabled,
            String baseUrl,
            int maxItems,
            int rowsPerPage,
            String userAgent
    ) {
        this(restClientBuilder, enabled, baseUrl, maxItems, 500, 10, rowsPerPage, userAgent, 0L, "", "", false, "", "", "");
    }

    public InternetArchiveImporter(
            RestClient.Builder restClientBuilder,
            boolean enabled,
            String baseUrl,
            int maxItems,
            int maxTracks,
            int maxTracksPerItem,
            int rowsPerPage,
            String userAgent,
            long requestDelayMs,
            String denylistRaw
    ) {
        this(restClientBuilder, enabled, baseUrl, maxItems, maxTracks, maxTracksPerItem, rowsPerPage, userAgent, requestDelayMs, denylistRaw, "", false, "", "", "");
    }

    @Autowired
    public InternetArchiveImporter(
            RestClient.Builder restClientBuilder,
            @Value("${openwave.ingestion.internet-archive.enabled:true}") boolean enabled,
            @Value("${openwave.ingestion.internet-archive.base-url:https://archive.org}") String baseUrl,
            @Value("${openwave.ingestion.internet-archive.max-items:60}") int maxItems,
            @Value("${openwave.ingestion.internet-archive.max-tracks:300}") int maxTracks,
            @Value("${openwave.ingestion.internet-archive.max-tracks-per-item:10}") int maxTracksPerItem,
            @Value("${openwave.ingestion.internet-archive.rows-per-page:50}") int rowsPerPage,
            @Value("${openwave.ingestion.internet-archive.user-agent:OpenWave/1.0 (+https://github.com/Lokesh-waran7/open-wave)}") String userAgent,
            @Value("${openwave.ingestion.internet-archive.request-delay-ms:100}") long requestDelayMs,
            @Value("${openwave.ingestion.internet-archive.denylist:}") String denylistRaw,
            @Value("${openwave.ingestion.internet-archive.denylist-prefixes:www.VintageSense.com}") String denylistPrefixesRaw,
            @Value("${openwave.ingestion.internet-archive.allowlist-first:true}") boolean allowlistFirst,
            @Value("${openwave.ingestion.internet-archive.allowed-identifiers:}") String allowedIdentifiersRaw,
            @Value("${openwave.ingestion.internet-archive.allowed-uploaders:mtg-info@upf.edu}") String allowedUploadersRaw,
            @Value("${openwave.ingestion.internet-archive.allowed-collections:librivoxaudio}") String allowedCollectionsRaw
    ) {
        String effectiveUserAgent = (userAgent == null || userAgent.isBlank()) ? DEFAULT_USER_AGENT : userAgent;
        this.restClient = restClientBuilder
                .baseUrl(baseUrl)
                .defaultHeader(HttpHeaders.USER_AGENT, effectiveUserAgent)
                .build();
        this.enabled = enabled;
        this.baseUrl = stripTrailingSlash(baseUrl);
        this.maxItems = Math.max(1, maxItems);
        this.maxTracks = Math.max(1, maxTracks);
        this.maxTracksPerItem = Math.max(1, maxTracksPerItem);
        this.rowsPerPage = Math.max(1, Math.min(rowsPerPage, 100));
        this.requestDelayMs = Math.max(0L, requestDelayMs);
        this.denylist = parseLowercaseSet(denylistRaw);
        this.denylistPrefixes = parseLowercaseList(denylistPrefixesRaw);
        this.allowlistFirst = allowlistFirst;
        this.allowedIdentifiers = parseLowercaseSet(allowedIdentifiersRaw);
        this.allowedUploaders = parseLowercaseSet(allowedUploadersRaw);
        this.allowedCollections = parseLowercaseSet(allowedCollectionsRaw);
    }

    @Override
    public CatalogSource getSource() {
        return CatalogSource.INTERNET_ARCHIVE;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }

    @Override
    public List<IngestedTrackData> fetchTracks(int limit) {
        if (!isEnabled()) {
            log.debug("Internet Archive ingestion is disabled");
            return List.of();
        }

        IngestionStats stats = new IngestionStats();
        Map<String, IngestedTrackData> deduplicated = new LinkedHashMap<>();

        List<DiscoveryItem> items = discoverItems();
        Set<String> itemsWithTracks = new LinkedHashSet<>();

        for (int i = 0; i < items.size(); i++) {
            if (deduplicated.size() >= maxTracks) {
                break;
            }
            DiscoveryItem item = items.get(i);
            if (denylist.contains(item.identifier())) {
                stats.recordRejection("denylisted_item");
                continue;
            }
            if (i > 0 && requestDelayMs > 0) {
                try {
                    Thread.sleep(requestDelayMs);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
            int before = deduplicated.size();
            fetchAndMapItem(item, deduplicated, stats);
            if (deduplicated.size() > before) {
                itemsWithTracks.add(item.identifier());
            }
        }

        log.info(
                "Internet Archive ingestion summary: distinctItemsDiscovered={}, distinctItemsImported={}, prepared={}, skipped={}, duplicate={}, rejected={}, reasons={}",
                items.size(),
                itemsWithTracks.size(),
                deduplicated.size(),
                stats.skipped,
                stats.duplicate,
                stats.rejected,
                stats.rejectionReasons
        );
        return new ArrayList<>(deduplicated.values());
    }

    List<DiscoveryItem> discoverItems() {
        Map<String, DiscoveryItem> uniqueByIdentifier = new LinkedHashMap<>();
        int perQueryCap = Math.max(1, (int) Math.ceil((double) maxItems / DISCOVERY_QUERIES.size()));

        for (DiscoveryQuery dq : DISCOVERY_QUERIES) {
            if (uniqueByIdentifier.size() >= maxItems) {
                break;
            }
            int collectedForQuery = 0;
            int page = 1;

            while (collectedForQuery < perQueryCap && uniqueByIdentifier.size() < maxItems) {
                int rows = Math.min(rowsPerPage, perQueryCap - collectedForQuery);
                int currentPage = page;

                JsonNode root;
                try {
                    root = restClient.get()
                            .uri(uriBuilder -> uriBuilder
                                    .path("/advancedsearch.php")
                                    .queryParam("q", dq.query())
                                    .queryParam("sort[]", "downloads desc")
                                    .queryParam("fl[]", "identifier")
                                    .queryParam("fl[]", "title")
                                    .queryParam("fl[]", "creator")
                                    .queryParam("fl[]", "language")
                                    .queryParam("fl[]", "subject")
                                    .queryParam("fl[]", "licenseurl")
                                    .queryParam("rows", rows)
                                    .queryParam("page", currentPage)
                                    .queryParam("output", "json")
                                    .build())
                            .retrieve()
                            .body(JsonNode.class);
                } catch (Exception ex) {
                    log.warn("Internet Archive discovery failed (label={}, page={}): {}", dq.label(), currentPage, ex.getMessage());
                    break;
                }

                JsonNode docs = root != null ? root.path("response").path("docs") : null;
                if (docs == null || !docs.isArray() || docs.isEmpty()) {
                    break;
                }

                for (JsonNode doc : docs) {
                    String identifier = firstText(doc.get("identifier"));
                    if (identifier != null && !identifier.isBlank() && !isDenylisted(identifier)) {
                        String id = identifier.trim();
                        uniqueByIdentifier.putIfAbsent(id, new DiscoveryItem(
                                id,
                                firstText(doc.get("title")),
                                firstText(doc.get("creator")),
                                firstText(doc.get("language")),
                                joinText(doc.get("subject")),
                                firstText(doc.get("licenseurl")),
                                dq.label()
                        ));
                        collectedForQuery++;
                    }
                    if (collectedForQuery >= perQueryCap || uniqueByIdentifier.size() >= maxItems) {
                        break;
                    }
                }

                if (docs.size() < rows) {
                    break;
                }
                page++;
            }
        }

        return new ArrayList<>(uniqueByIdentifier.values());
    }

    void fetchAndMapItem(
            DiscoveryItem discovery,
            Map<String, IngestedTrackData> deduplicated,
            IngestionStats stats
    ) {
        JsonNode root;
        try {
            root = restClient.get()
                    .uri("/metadata/{identifier}", discovery.identifier())
                    .retrieve()
                    .body(JsonNode.class);
        } catch (Exception ex) {
            stats.recordRejection("metadata_fetch_error");
            log.warn("Failed to fetch Internet Archive metadata for {}: {}", discovery.identifier(), ex.getMessage());
            return;
        }

        mapItemMetadata(discovery, root, deduplicated, stats);
    }

    void mapItemMetadata(
            DiscoveryItem discovery,
            JsonNode root,
            Map<String, IngestedTrackData> deduplicated,
            IngestionStats stats
    ) {
        if (root == null || root.isMissingNode() || root.isNull()) {
            stats.recordRejection("empty_metadata");
            return;
        }

        if (isDenylisted(discovery.identifier())) {
            stats.recordRejection("denylisted_item");
            return;
        }

        if (isTruthy(root.get("is_dark"))) {
            stats.recordRejection("dark_item");
            return;
        }

        JsonNode metadata = root.path("metadata");
        if (metadata.isMissingNode() || metadata.isNull()) {
            stats.recordRejection("missing_metadata_block");
            return;
        }

        if (isTruthy(metadata.get("access-restricted-item"))) {
            stats.recordRejection("restricted_item");
            return;
        }

        if (allowlistFirst && !isAllowlisted(discovery.identifier(), metadata)) {
            log.info("Internet Archive item {} (uploader={}, collections={}) needs review — not on allowlist",
                    discovery.identifier(), firstText(metadata.get("uploader")), joinText(metadata.get("collection")));
            stats.recordRejection("needs_review");
            return;
        }

        String rawLicenseUrl = firstNonBlank(
                firstText(metadata.get("licenseurl")),
                discovery.licenseUrl()
        );
        Optional<LicenseValidator.ValidatedLicense> validatedLicense = LicenseValidator.validate(rawLicenseUrl);
        if (validatedLicense.isEmpty()) {
            stats.recordRejection(rawLicenseUrl == null || rawLicenseUrl.isBlank()
                    ? "missing_license_url"
                    : "unrecognized_license_url");
            return;
        }

        JsonNode files = root.path("files");
        if (!files.isArray() || files.isEmpty()) {
            stats.recordSkipped();
            return;
        }

        String itemTitle = firstNonBlank(firstText(metadata.get("title")), discovery.title(), discovery.identifier());
        String itemArtist = firstNonBlank(firstText(metadata.get("creator")), discovery.creator(), "Unknown Artist");
        String itemAlbum = firstNonBlank(firstText(metadata.get("album")), itemTitle);
        String itemLang = firstText(metadata.get("language"));
        String itemSubj = joinText(metadata.get("subject"));
        String genre = resolveGenre(itemLang, itemSubj, discovery.language(), discovery.subject(), discovery.queryLabel());
        String language = resolveLanguage(itemLang, itemSubj, discovery.language(), discovery.subject(), itemTitle);
        ContentType contentType = resolveContentType(metadata, itemTitle, itemSubj, genre);
        LocalDate releaseDate = parseDate(firstText(metadata.get("date")));
        String coverUrl = findRealCoverUrl(files, discovery.identifier());

        int addedForItem = 0;
        for (JsonNode file : files) {
            if (deduplicated.size() >= maxTracks || addedForItem >= maxTracksPerItem) {
                if (addedForItem >= maxTracksPerItem) {
                    stats.recordSkipped();
                }
                break;
            }
            if (isTruthy(file.get("private")) || isTruthy(file.get("access-restricted"))) {
                stats.recordRejection("restricted_file");
                continue;
            }

            String filename = firstText(file.get("name"));
            String format = firstText(file.get("format"));
            if (filename == null || filename.isBlank() || format == null) {
                stats.recordSkipped();
                continue;
            }

            String normalizedFormat = format.trim().toUpperCase(Locale.ROOT);
            if (!ACCEPTED_MP3_FORMATS.contains(normalizedFormat)
                    || !filename.toLowerCase(Locale.ROOT).endsWith(".mp3")) {
                stats.recordSkipped();
                continue;
            }

            Integer durationSec = parseDurationSeconds(firstText(file.get("length")));
            if (durationSec == null) {
                stats.recordRejection("unverifiable_duration");
                continue;
            }
            if (durationSec < MIN_DURATION_SECONDS) {
                stats.recordRejection("duration_below_30s");
                continue;
            }

            String externalId = discovery.identifier() + ":" + filename;
            if (externalId.length() > MAX_EXTERNAL_ID_LENGTH) {
                stats.recordRejection("external_id_too_long");
                continue;
            }

            if (deduplicated.containsKey(externalId)) {
                stats.duplicate++;
                continue;
            }

            String trackTitle = firstNonBlank(
                    firstText(file.get("title")),
                    deriveTrackTitle(itemTitle, filename, files.size())
            );
            String trackArtist = firstNonBlank(
                    firstText(file.get("creator")),
                    firstText(file.get("artist")),
                    itemArtist
            );
            String externalArtistId = buildExternalArtistId(trackArtist, discovery.identifier());
            String streamUrl = buildStreamUrl(baseUrl, discovery.identifier(), filename);
            Integer bitrate = parseBitrate(firstText(file.get("bitrate")));

            IngestedTrackData data = new IngestedTrackData(
                    CatalogSource.INTERNET_ARCHIVE,
                    externalId,
                    truncate(trackTitle, 255),
                    durationSec,
                    genre,
                    language,
                    contentType,
                    streamUrl,
                    bitrate,
                    validatedLicense.get().licenseType(),
                    validatedLicense.get().licenseUrl(),
                    true,
                    externalArtistId,
                    truncate(trackArtist, 255),
                    null,
                    truncate(discovery.identifier(), 255),
                    truncate(itemAlbum, 255),
                    coverUrl,
                    releaseDate
            );
            deduplicated.put(externalId, data);
            addedForItem++;
        }
    }

    static String buildStreamUrl(String baseUrl, String identifier, String filename) {
        return stripTrailingSlash(baseUrl)
                + "/download/"
                + encodePathSegment(identifier)
                + "/"
                + encodePathSegments(filename);
    }

    static String encodePathSegments(String path) {
        String trimmed = path.startsWith("/") ? path.substring(1) : path;
        String[] parts = trimmed.split("/", -1);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) {
                sb.append('/');
            }
            sb.append(encodePathSegment(parts[i]));
        }
        return sb.toString();
    }

    static String encodePathSegment(String segment) {
        return URLEncoder.encode(segment, StandardCharsets.UTF_8).replace("+", "%20");
    }

    static Integer parseDurationSeconds(String rawLength) {
        if (rawLength == null || rawLength.isBlank()) {
            return null;
        }
        String trimmed = rawLength.trim();
        try {
            if (trimmed.contains(":")) {
                String[] parts = trimmed.split(":");
                if (parts.length == 2) {
                    int minutes = Integer.parseInt(parts[0].trim());
                    double seconds = Double.parseDouble(parts[1].trim());
                    if (minutes < 0 || seconds < 0) return null;
                    return (int) Math.round(minutes * 60 + seconds);
                }
                if (parts.length == 3) {
                    int hours = Integer.parseInt(parts[0].trim());
                    int minutes = Integer.parseInt(parts[1].trim());
                    double seconds = Double.parseDouble(parts[2].trim());
                    if (hours < 0 || minutes < 0 || seconds < 0) return null;
                    return (int) Math.round(hours * 3600 + minutes * 60 + seconds);
                }
                return null;
            }
            double parsed = Double.parseDouble(trimmed);
            if (!Double.isFinite(parsed) || parsed <= 0) {
                return null;
            }
            return (int) Math.round(parsed);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private static String resolveLanguage(String itemLanguage, String itemSubject, String docLanguage, String docSubject, String title) {
        String langRaw = (firstNonBlank(itemLanguage, "") + " " + firstNonBlank(docLanguage, "")).toLowerCase(Locale.ROOT);
        if (langRaw.contains("tam") || langRaw.contains("tamil")) return "Tamil";
        if (langRaw.contains("hin") || langRaw.contains("hindi")) return "Hindi";
        if (langRaw.contains("san") || langRaw.contains("sanskrit")) return "Sanskrit";

        String subjAndTitle = (firstNonBlank(itemSubject, "") + " " + firstNonBlank(docSubject, "") + " " + firstNonBlank(title, "")).toLowerCase(Locale.ROOT);
        if (subjAndTitle.contains("tamil")) return "Tamil";
        if (subjAndTitle.contains("hindi")) return "Hindi";
        if (subjAndTitle.contains("sanskrit")) return "Sanskrit";
        return null;
    }

    private static String resolveGenre(String itemLanguage, String itemSubject, String docLanguage, String docSubject, String queryLabel) {
        String combined = (firstNonBlank(itemLanguage, "") + " " + firstNonBlank(docLanguage, "") + " "
                + firstNonBlank(itemSubject, "") + " " + firstNonBlank(docSubject, "")).toLowerCase(Locale.ROOT);
        if (combined.contains("carnatic")) return "Carnatic";
        if (combined.contains("hindustani")) return "Hindustani";
        if (combined.contains("devotional") || combined.contains("bhajan")) return "Devotional";
        if (combined.contains("folk")) return "Folk";
        if (combined.contains("classical")) return "Classical";
        if (combined.contains("tamil") || combined.contains("tam")) return "Tamil";
        if (combined.contains("hindi") || combined.contains("hin")) return "Hindi";
        if (combined.contains("bollywood")) return "Bollywood";
        if (combined.contains("indian")) return "Indian";
        if (queryLabel != null && !queryLabel.isBlank() && !queryLabel.contains("/")) return queryLabel;
        return "World";
    }

    private static Set<String> parseDenylist(String raw) {
        if (raw == null || raw.isBlank()) {
            return Set.of();
        }
        Set<String> set = new HashSet<>();
        for (String part : raw.split(",")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                set.add(trimmed);
            }
        }
        return Set.copyOf(set);
    }

    private static String deriveTrackTitle(String itemTitle, String filename, int totalFiles) {
        String stem = filename;
        int slash = stem.lastIndexOf('/');
        if (slash >= 0) {
            stem = stem.substring(slash + 1);
        }
        if (stem.toLowerCase(Locale.ROOT).endsWith(".mp3")) {
            stem = stem.substring(0, stem.length() - 4);
        }
        stem = stem.replace('_', ' ').replace('-', ' ').trim();
        if (totalFiles <= 1 && itemTitle != null && !itemTitle.isBlank()) {
            return itemTitle;
        }
        return stem.isBlank() ? itemTitle : stem;
    }

    private static String buildExternalArtistId(String artistName, String identifier) {
        String slug = artistName.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        if (slug.isBlank()) {
            slug = identifier;
        }
        return truncate("ia:" + slug, MAX_EXTERNAL_ID_LENGTH);
    }

    private static Integer parseBitrate(String raw) {
        if (raw == null || raw.isBlank()) return 128;
        try {
            int val = (int) Math.round(Double.parseDouble(raw.trim()));
            return val > 0 ? val : 128;
        } catch (NumberFormatException ex) {
            return 128;
        }
    }

    private static LocalDate parseDate(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String trimmed = raw.trim();
        if (trimmed.length() >= 10) {
            try {
                return LocalDate.parse(trimmed.substring(0, 10));
            } catch (Exception ignored) {
                return null;
            }
        }
        return null;
    }

    private static boolean isTruthy(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return false;
        }
        if (node.isBoolean()) {
            return node.asBoolean();
        }
        return "true".equalsIgnoreCase(node.asText().trim()) || "1".equals(node.asText().trim());
    }

    private boolean isDenylisted(String identifier) {
        if (identifier == null || identifier.isBlank()) return true;
        String lower = identifier.trim().toLowerCase(Locale.ROOT);
        if (denylist.contains(lower)) return true;
        for (String prefix : denylistPrefixes) {
            if (lower.startsWith(prefix)) return true;
        }
        return false;
    }

    private boolean isAllowlisted(String identifier, JsonNode metadata) {
        if (identifier != null && allowedIdentifiers.contains(identifier.trim().toLowerCase(Locale.ROOT))) {
            return true;
        }
        String uploader = firstText(metadata.get("uploader"));
        if (uploader != null && allowedUploaders.contains(uploader.trim().toLowerCase(Locale.ROOT))) {
            return true;
        }
        JsonNode collectionNode = metadata.get("collection");
        if (collectionNode != null && !collectionNode.isMissingNode() && !collectionNode.isNull()) {
            if (collectionNode.isArray()) {
                for (JsonNode c : collectionNode) {
                    String val = c.asText("");
                    if (!val.isBlank() && allowedCollections.contains(val.trim().toLowerCase(Locale.ROOT))) {
                        return true;
                    }
                }
            } else {
                String val = collectionNode.asText("");
                if (!val.isBlank() && allowedCollections.contains(val.trim().toLowerCase(Locale.ROOT))) {
                    return true;
                }
            }
        }
        return false;
    }

    static ContentType resolveContentType(JsonNode metadata, String itemTitle, String itemSubj, String genre) {
        String collections = joinText(metadata.get("collection"));
        String combined = (Objects.toString(collections, "") + " "
                + Objects.toString(itemTitle, "") + " "
                + Objects.toString(itemSubj, "") + " "
                + Objects.toString(genre, "")).toLowerCase(Locale.ROOT);
        if (combined.contains("librivox")
                || combined.contains("audiobook")
                || combined.contains("audio_bookspoetry")
                || combined.contains("sermon")
                || combined.contains("lecture")
                || combined.contains("bayan")
                || combined.contains("discourse")
                || combined.contains("spoken word")
                || combined.contains("spoken_word")) {
            return ContentType.SPOKEN_WORD;
        }
        return ContentType.MUSIC;
    }

    private static Set<String> parseLowercaseSet(String raw) {
        if (raw == null || raw.isBlank()) return Set.of();
        Set<String> set = new LinkedHashSet<>();
        for (String part : raw.split(",")) {
            String trimmed = part.trim().toLowerCase(Locale.ROOT);
            if (!trimmed.isEmpty()) set.add(trimmed);
        }
        return Set.copyOf(set);
    }

    private static List<String> parseLowercaseList(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        List<String> list = new ArrayList<>();
        for (String part : raw.split(",")) {
            String trimmed = part.trim().toLowerCase(Locale.ROOT);
            if (!trimmed.isEmpty()) list.add(trimmed);
        }
        return List.copyOf(list);
    }

    private static String firstText(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }
        if (node.isArray()) {
            for (JsonNode child : node) {
                String text = child.asText(null);
                if (text != null && !text.isBlank()) {
                    return text.trim();
                }
            }
            return null;
        }
        String text = node.asText(null);
        return (text != null && !text.isBlank()) ? text.trim() : null;
    }

    private static String joinText(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }
        if (node.isArray()) {
            List<String> parts = new ArrayList<>();
            for (JsonNode child : node) {
                String text = child.asText(null);
                if (text != null && !text.isBlank()) {
                    parts.add(text.trim());
                }
            }
            return String.join(" ", parts);
        }
        return firstText(node);
    }

    private static String firstNonBlank(String... candidates) {
        for (String candidate : candidates) {
            if (candidate != null && !candidate.isBlank()) {
                return candidate.trim();
            }
        }
        return null;
    }

    private static String stripTrailingSlash(String value) {
        if (value == null) return "";
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

    private String findRealCoverUrl(JsonNode files, String identifier) {
        if (!files.isArray()) {
            return null;
        }
        for (JsonNode file : files) {
            if (isTruthy(file.get("private")) || isTruthy(file.get("access-restricted"))) {
                continue;
            }
            String filename = firstText(file.get("name"));
            if (filename == null || filename.isBlank()) {
                continue;
            }
            String lower = filename.toLowerCase(Locale.ROOT);
            if (!(lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png"))) {
                continue;
            }
            if (lower.contains("_spectrogram.") || lower.contains("_waveform.")) {
                continue;
            }
            return baseUrl + "/download/" + encodePathSegment(identifier) + "/" + encodePathSegments(filename);
        }
        return null;
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) return null;
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }

    record DiscoveryQuery(String label, String query) {}

    record DiscoveryItem(
            String identifier,
            String title,
            String creator,
            String language,
            String subject,
            String licenseUrl,
            String queryLabel
    ) {
        DiscoveryItem(String identifier, String title, String creator, String language, String subject, String licenseUrl) {
            this(identifier, title, creator, language, subject, licenseUrl, null);
        }
    }

    static class IngestionStats {
        int skipped;
        int duplicate;
        int rejected;
        final Map<String, Integer> rejectionReasons = new LinkedHashMap<>();

        void recordSkipped() {
            skipped++;
        }

        void recordRejection(String reason) {
            rejected++;
            rejectionReasons.merge(reason, 1, Integer::sum);
        }
    }
}
