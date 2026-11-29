package com.musicapp.catalog.controller;

import com.musicapp.catalog.dto.*;
import com.musicapp.catalog.service.CatalogService;
import com.musicapp.common.dto.PagedResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Catalog", description = "Public endpoints for browsing and searching legally licensed music")
public class CatalogController {

    private final CatalogService catalogService;

    public CatalogController(CatalogService catalogService) {
        this.catalogService = catalogService;
    }

    @GetMapping("/home")
    @Operation(summary = "Get featured tracks, new releases, and available genres")
    public HomeResponse home(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalogService.getHome(page, size);
    }

    @GetMapping("/tracks")
    @Operation(summary = "Browse active tracks with optional genre, language, and contentType filters")
    public PagedResponse<TrackDto> listTracks(
            @RequestParam(required = false) String genre,
            @RequestParam(required = false) String language,
            @RequestParam(required = false) String contentType,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalogService.listTracks(genre, language, contentType, page, size);
    }

    @GetMapping("/tracks/{id}")
    @Operation(summary = "Get track metadata, stream URL, and license attribution")
    public TrackDto getTrack(@PathVariable UUID id) {
        return catalogService.getTrack(id);
    }

    @GetMapping("/search")
    @Operation(summary = "Search tracks, artists, and albums with optional language and contentType filters")
    public SearchResponse search(
            @RequestParam("q") String query,
            @RequestParam(required = false) String language,
            @RequestParam(required = false) String contentType,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalogService.search(query, language, contentType, page, size);
    }

    @GetMapping("/artists/{id}")
    @Operation(summary = "Get artist details, tracks, and albums")
    public ArtistDetailDto getArtist(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalogService.getArtist(id, page, size);
    }

    @GetMapping("/albums/{id}")
    @Operation(summary = "Get album details and tracklist")
    public AlbumDetailDto getAlbum(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return catalogService.getAlbum(id, page, size);
    }
}
