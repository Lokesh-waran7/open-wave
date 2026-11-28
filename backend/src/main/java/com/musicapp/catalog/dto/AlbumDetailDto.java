package com.musicapp.catalog.dto;

import com.musicapp.common.dto.PagedResponse;

public record AlbumDetailDto(
        AlbumDto album,
        PagedResponse<TrackDto> tracks
) {
}
