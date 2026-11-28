package com.musicapp.catalog.dto;

import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.CatalogSource;

import java.util.UUID;

public record ArtistDto(
        UUID id,
        String name,
        String bio,
        String avatarUrl,
        CatalogSource source,
        String externalId
) {
    public static ArtistDto from(Artist artist) {
        return new ArtistDto(
                artist.getId(),
                artist.getName(),
                artist.getBio(),
                artist.getAvatarUrl(),
                artist.getSource(),
                artist.getExternalId()
        );
    }
}
