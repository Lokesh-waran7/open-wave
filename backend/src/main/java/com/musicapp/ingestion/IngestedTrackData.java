package com.musicapp.ingestion;

import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.model.ContentType;

import java.time.LocalDate;

public record IngestedTrackData(
        CatalogSource source,
        String externalTrackId,
        String title,
        int durationSec,
        String genre,
        String language,
        ContentType contentType,
        String streamUrl,
        Integer bitrate,
        String licenseType,
        String licenseUrl,
        boolean downloadAllowed,
        String externalArtistId,
        String artistName,
        String artistAvatarUrl,
        String externalAlbumId,
        String albumTitle,
        String albumCoverUrl,
        LocalDate albumReleaseDate
) {
    public IngestedTrackData(
            CatalogSource source,
            String externalTrackId,
            String title,
            int durationSec,
            String genre,
            String language,
            String streamUrl,
            Integer bitrate,
            String licenseType,
            String licenseUrl,
            boolean downloadAllowed,
            String externalArtistId,
            String artistName,
            String artistAvatarUrl,
            String externalAlbumId,
            String albumTitle,
            String albumCoverUrl,
            LocalDate albumReleaseDate
    ) {
        this(
                source, externalTrackId, title, durationSec, genre, language, ContentType.MUSIC,
                streamUrl, bitrate, licenseType, licenseUrl, downloadAllowed,
                externalArtistId, artistName, artistAvatarUrl,
                externalAlbumId, albumTitle, albumCoverUrl, albumReleaseDate
        );
    }

    public IngestedTrackData(
            CatalogSource source,
            String externalTrackId,
            String title,
            int durationSec,
            String genre,
            String streamUrl,
            Integer bitrate,
            String licenseType,
            String licenseUrl,
            boolean downloadAllowed,
            String externalArtistId,
            String artistName,
            String artistAvatarUrl,
            String externalAlbumId,
            String albumTitle,
            String albumCoverUrl,
            LocalDate albumReleaseDate
    ) {
        this(
                source, externalTrackId, title, durationSec, genre, null, ContentType.MUSIC,
                streamUrl, bitrate, licenseType, licenseUrl, downloadAllowed,
                externalArtistId, artistName, artistAvatarUrl,
                externalAlbumId, albumTitle, albumCoverUrl, albumReleaseDate
        );
    }
}
