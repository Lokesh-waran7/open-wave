package com.musicapp.catalog.dto;

import com.musicapp.catalog.model.Album;
import com.musicapp.catalog.model.CatalogSource;

import java.time.LocalDate;
import java.util.UUID;

public record AlbumDto(
        UUID id,
        UUID artistId,
        String artistName,
        String title,
        String coverUrl,
        LocalDate releaseDate,
        CatalogSource source,
        String externalId
) {
    public static AlbumDto from(Album album) {
        return new AlbumDto(
                album.getId(),
                album.getArtist().getId(),
                album.getArtist().getName(),
                album.getTitle(),
                album.getCoverUrl(),
                album.getReleaseDate(),
                album.getSource(),
                album.getExternalId()
        );
    }
}
