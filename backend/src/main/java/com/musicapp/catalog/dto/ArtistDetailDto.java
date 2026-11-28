package com.musicapp.catalog.dto;

import com.musicapp.common.dto.PagedResponse;

public record ArtistDetailDto(
        ArtistDto artist,
        PagedResponse<TrackDto> tracks,
        PagedResponse<AlbumDto> albums
) {
}
