package com.musicapp.catalog.dto;

import com.musicapp.common.dto.PagedResponse;

import java.util.List;

public record HomeResponse(
        PagedResponse<TrackDto> featuredTracks,
        PagedResponse<AlbumDto> newReleases,
        List<String> genres,
        PagedResponse<TrackDto> tamilTracks
) {
    public HomeResponse(
            PagedResponse<TrackDto> featuredTracks,
            PagedResponse<AlbumDto> newReleases,
            List<String> genres
    ) {
        this(featuredTracks, newReleases, genres, new PagedResponse<>(List.of(), 0, 20, 0, 0, false));
    }
}
