package com.musicapp.ingestion;

import com.musicapp.catalog.model.Album;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.catalog.repository.AlbumRepository;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CatalogIngestionService {

    private static final Logger log = LoggerFactory.getLogger(CatalogIngestionService.class);
    private static final int DEFAULT_BATCH_LIMIT = 200;

    private final List<CatalogSourceImporter> importers;
    private final ArtistRepository artistRepository;
    private final AlbumRepository albumRepository;
    private final TrackRepository trackRepository;
    private final boolean runOnStartup;

    public CatalogIngestionService(
            List<CatalogSourceImporter> importers,
            ArtistRepository artistRepository,
            AlbumRepository albumRepository,
            TrackRepository trackRepository
    ) {
        this(importers, artistRepository, albumRepository, trackRepository, false);
    }

    @Autowired
    public CatalogIngestionService(
            List<CatalogSourceImporter> importers,
            ArtistRepository artistRepository,
            AlbumRepository albumRepository,
            TrackRepository trackRepository,
            @Value("${openwave.ingestion.run-on-startup:false}") boolean runOnStartup
    ) {
        this.importers = importers;
        this.artistRepository = artistRepository;
        this.albumRepository = albumRepository;
        this.trackRepository = trackRepository;
        this.runOnStartup = runOnStartup;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void ingestOnStartupIfEnabled() {
        if (runOnStartup) {
            ingestAll(DEFAULT_BATCH_LIMIT);
        }
    }

    @Scheduled(cron = "${openwave.ingestion.jamendo.cron:0 0 3 * * *}")
    public void scheduledJamendoIngest() {
        ingestSource(com.musicapp.catalog.model.CatalogSource.JAMENDO, DEFAULT_BATCH_LIMIT);
    }

    @Scheduled(cron = "${openwave.ingestion.internet-archive.cron:0 0 4 * * SUN}")
    public void scheduledInternetArchiveIngest() {
        ingestSource(com.musicapp.catalog.model.CatalogSource.INTERNET_ARCHIVE, DEFAULT_BATCH_LIMIT);
    }

    @Transactional
    @CacheEvict(value = {"home", "tracks", "search", "artists", "albums"}, allEntries = true)
    public int ingestSource(com.musicapp.catalog.model.CatalogSource targetSource, int limitPerSource) {
        int totalSaved = 0;
        for (CatalogSourceImporter importer : importers) {
            if (importer.getSource() != targetSource || !importer.isEnabled()) {
                continue;
            }
            totalSaved += runImporter(importer, limitPerSource);
        }
        return totalSaved;
    }

    @Transactional
    @CacheEvict(value = {"home", "tracks", "search", "artists", "albums"}, allEntries = true)
    public int ingestAll(int limitPerSource) {
        int totalSaved = 0;
        for (CatalogSourceImporter importer : importers) {
            if (!importer.isEnabled()) {
                continue;
            }
            totalSaved += runImporter(importer, limitPerSource);
        }
        return totalSaved;
    }

    private int runImporter(CatalogSourceImporter importer, int limitPerSource) {
        try {
            List<IngestedTrackData> fetched = importer.fetchTracks(limitPerSource);
            int inserted = saveAllDeduplicated(fetched);
            int skipped = Math.max(0, fetched.size() - inserted);
            log.info("Ingestion summary for {}: fetched={}, inserted={}, skipped={}",
                    importer.getSource(), fetched.size(), inserted, skipped);
            return inserted;
        } catch (Exception ex) {
            log.error("Ingestion failed for source {}: {}", importer.getSource(), ex.getMessage());
            return 0;
        }
    }

    int saveAllDeduplicated(List<IngestedTrackData> items) {
        int savedCount = 0;
        for (IngestedTrackData item : items) {
            if (trackRepository.findBySourceAndExternalId(item.source(), item.externalTrackId()).isPresent()) {
                continue;
            }

            Artist artist = artistRepository
                    .findBySourceAndExternalId(item.source(), item.externalArtistId())
                    .orElseGet(() -> {
                        Artist created = new Artist();
                        created.setSource(item.source());
                        created.setExternalId(item.externalArtistId());
                        created.setName(item.artistName());
                        created.setAvatarUrl(item.artistAvatarUrl());
                        return artistRepository.save(created);
                    });

            Album album = null;
            if (item.externalAlbumId() != null && item.albumTitle() != null) {
                album = albumRepository
                        .findBySourceAndExternalId(item.source(), item.externalAlbumId())
                        .orElseGet(() -> {
                            Album created = new Album();
                            created.setSource(item.source());
                            created.setExternalId(item.externalAlbumId());
                            created.setArtist(artist);
                            created.setTitle(item.albumTitle());
                            created.setCoverUrl(item.albumCoverUrl());
                            created.setReleaseDate(item.albumReleaseDate());
                            return albumRepository.save(created);
                        });
            }

            Track track = new Track();
            track.setSource(item.source());
            track.setExternalId(item.externalTrackId());
            track.setTitle(item.title());
            track.setArtist(artist);
            track.setAlbum(album);
            track.setContentType(item.contentType() != null ? item.contentType() : com.musicapp.catalog.model.ContentType.MUSIC);
            track.setDurationSec(item.durationSec());
            track.setGenre(item.genre());
            track.setLanguage(item.language());
            track.setStreamUrl(item.streamUrl());
            track.setBitrate(item.bitrate());
            track.setLicenseType(item.licenseType());
            track.setLicenseUrl(item.licenseUrl());
            track.setDownloadAllowed(item.downloadAllowed());
            track.setStatus(TrackStatus.ACTIVE);
            trackRepository.save(track);
            savedCount++;
        }
        return savedCount;
    }
}
