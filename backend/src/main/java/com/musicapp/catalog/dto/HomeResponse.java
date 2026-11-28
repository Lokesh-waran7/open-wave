package com.musicapp.catalog.dto;

import com.musicapp.common.dto.PagedResponse;

import java.util.List;

public record HomeResponse(
        PagedResponse<TrackDto> featuredTracks,
        PagedResponse<AlbumDto> newReleases,
        List<String> genres
) {
}
