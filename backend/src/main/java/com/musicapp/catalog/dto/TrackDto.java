package com.musicapp.catalog.dto;

import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.ContentType;
import com.musicapp.catalog.model.Track;

import java.util.UUID;

public record TrackDto(
        UUID id,
        String title,
        UUID artistId,
        String artistName,
        UUID albumId,
        String albumTitle,
        String coverUrl,
        int durationSec,
        String genre,
        String language,
        ContentType contentType,
        String streamUrl,
        Integer bitrate,
        String licenseType,
        String licenseUrl,
        CatalogSource source,
        String externalId,
        boolean downloadAllowed
) {
    public TrackDto(
            UUID id,
            String title,
            UUID artistId,
            String artistName,
            UUID albumId,
            String albumTitle,
            String coverUrl,
            int durationSec,
            String genre,
            String streamUrl,
            Integer bitrate,
            String licenseType,
            String licenseUrl,
            CatalogSource source,
            String externalId,
            boolean downloadAllowed
    ) {
        this(
                id, title, artistId, artistName, albumId, albumTitle, coverUrl,
                durationSec, genre, null, ContentType.MUSIC, streamUrl, bitrate, licenseType, licenseUrl,
                source, externalId, downloadAllowed
        );
    }

    public static TrackDto from(Track track) {
        return new TrackDto(
                track.getId(),
                track.getTitle(),
                track.getArtist().getId(),
                track.getArtist().getName(),
                track.getAlbum() != null ? track.getAlbum().getId() : null,
                track.getAlbum() != null ? track.getAlbum().getTitle() : null,
                track.getAlbum() != null ? track.getAlbum().getCoverUrl() : null,
                track.getDurationSec(),
                track.getGenre(),
                track.getLanguage(),
                track.getContentType(),
                track.getStreamUrl(),
                track.getBitrate(),
                track.getLicenseType(),
                track.getLicenseUrl(),
                track.getSource(),
                track.getExternalId(),
                track.isDownloadAllowed()
        );
    }
}
