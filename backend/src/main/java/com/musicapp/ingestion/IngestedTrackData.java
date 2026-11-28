package com.musicapp.ingestion;

import com.musicapp.catalog.model.CatalogSource;

import java.time.LocalDate;

public record IngestedTrackData(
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
}
