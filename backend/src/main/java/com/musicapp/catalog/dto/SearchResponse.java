package com.musicapp.catalog.dto;

import com.musicapp.common.dto.PagedResponse;

public record SearchResponse(
        String query,
        PagedResponse<TrackDto> tracks,
        PagedResponse<ArtistDto> artists,
        PagedResponse<AlbumDto> albums
) {
}
