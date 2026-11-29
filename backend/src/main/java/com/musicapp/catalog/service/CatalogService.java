package com.musicapp.catalog.service;

import com.musicapp.catalog.dto.*;
import com.musicapp.catalog.model.Album;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.catalog.repository.AlbumRepository;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.common.exception.ResourceNotFoundException;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class CatalogService {

    private static final int MAX_PAGE_SIZE = 50;

    private final TrackRepository trackRepository;
    private final ArtistRepository artistRepository;
    private final AlbumRepository albumRepository;

    public CatalogService(
            TrackRepository trackRepository,
            ArtistRepository artistRepository,
            AlbumRepository albumRepository
    ) {
        this.trackRepository = trackRepository;
        this.artistRepository = artistRepository;
        this.albumRepository = albumRepository;
    }

    @Cacheable(value = "home", key = "#page + '-' + #size")
    public HomeResponse getHome(int page, int size) {
        Pageable pageable = boundedPage(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<TrackDto> featuredTracks = trackRepository
                .findByStatusOrderByCreatedAtDesc(TrackStatus.ACTIVE, pageable)
                .map(TrackDto::from);
        Page<AlbumDto> newReleases = albumRepository
                .findAll(boundedPage(page, Math.min(size, 20), Sort.by(Sort.Direction.DESC, "releaseDate")))
                .map(AlbumDto::from);
        List<String> genres = trackRepository.findDistinctGenres(TrackStatus.ACTIVE);
        Page<TrackDto> tamilTracks = trackRepository
                .findByStatusAndLanguageIgnoreCaseOrderByCreatedAtDesc(
                        TrackStatus.ACTIVE,
                        "Tamil",
                        PageRequest.of(0, 20)
                )
                .map(TrackDto::from);

        return new HomeResponse(
                PagedResponse.from(featuredTracks),
                PagedResponse.from(newReleases),
                genres,
                PagedResponse.from(tamilTracks)
        );
    }

    public PagedResponse<TrackDto> listTracks(String genre, int page, int size) {
        return listTracks(genre, null, page, size);
    }

    @Cacheable(value = "tracks", key = "(#genre != null ? #genre : 'all') + '-' + (#language != null ? #language : 'all') + '-' + #page + '-' + #size")
    public PagedResponse<TrackDto> listTracks(String genre, String language, int page, int size) {
        Pageable pageable = boundedPage(page, size, Sort.unsorted());
        boolean hasGenre = genre != null && !genre.isBlank();
        boolean hasLanguage = language != null && !language.isBlank();
        Page<Track> result;
        if (hasGenre && hasLanguage) {
            result = trackRepository.findByStatusAndGenreIgnoreCaseAndLanguageIgnoreCaseOrderByCreatedAtDesc(
                    TrackStatus.ACTIVE, genre.trim(), language.trim(), pageable);
        } else if (hasGenre) {
            result = trackRepository.findByStatusAndGenreIgnoreCaseOrderByCreatedAtDesc(
                    TrackStatus.ACTIVE, genre.trim(), pageable);
        } else if (hasLanguage) {
            result = trackRepository.findByStatusAndLanguageIgnoreCaseOrderByCreatedAtDesc(
                    TrackStatus.ACTIVE, language.trim(), pageable);
        } else {
            result = trackRepository.findByStatusOrderByCreatedAtDesc(TrackStatus.ACTIVE, pageable);
        }
        return PagedResponse.from(result.map(TrackDto::from));
    }

    @Cacheable(value = "tracks", key = "#id")
    public TrackDto getTrack(UUID id) {
        Track track = trackRepository.findByIdAndStatus(id, TrackStatus.ACTIVE)
                .orElseThrow(() -> new ResourceNotFoundException("Track not found: " + id));
        return TrackDto.from(track);
    }

    public SearchResponse search(String query, int page, int size) {
        return search(query, null, page, size);
    }

    @Cacheable(value = "search", key = "#query.toLowerCase() + '-' + (#language != null ? #language.toLowerCase() : 'all') + '-' + #page + '-' + #size")
    public SearchResponse search(String query, String language, int page, int size) {
        String trimmed = query == null ? "" : query.trim();
        if (trimmed.isEmpty()) {
            throw new IllegalArgumentException("Search query 'q' must not be blank");
        }
        String langFilter = (language == null || language.isBlank()) ? "" : language.trim();
        Pageable pageable = boundedPage(page, size, Sort.unsorted());
        Page<TrackDto> tracks = trackRepository.searchFullText(trimmed, langFilter, pageable).map(TrackDto::from);
        Page<ArtistDto> artists = artistRepository.searchByName(trimmed, pageable).map(ArtistDto::from);
        Page<AlbumDto> albums = albumRepository.searchByTitleOrArtist(trimmed, pageable).map(AlbumDto::from);

        return new SearchResponse(
                trimmed,
                PagedResponse.from(tracks),
                PagedResponse.from(artists),
                PagedResponse.from(albums)
        );
    }

    @Cacheable(value = "artists", key = "#id + '-' + #page + '-' + #size")
    public ArtistDetailDto getArtist(UUID id, int page, int size) {
        Artist artist = artistRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Artist not found: " + id));
        Pageable pageable = boundedPage(page, size, Sort.unsorted());
        Page<TrackDto> tracks = trackRepository
                .findByArtistIdAndStatusOrderByCreatedAtDesc(id, TrackStatus.ACTIVE, pageable)
                .map(TrackDto::from);
        Page<AlbumDto> albums = albumRepository
                .findByArtistIdOrderByReleaseDateDesc(id, pageable)
                .map(AlbumDto::from);

        return new ArtistDetailDto(ArtistDto.from(artist), PagedResponse.from(tracks), PagedResponse.from(albums));
    }

    @Cacheable(value = "albums", key = "#id + '-' + #page + '-' + #size")
    public AlbumDetailDto getAlbum(UUID id, int page, int size) {
        Album album = albumRepository.findWithArtistById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Album not found: " + id));
        Pageable pageable = boundedPage(page, size, Sort.unsorted());
        Page<TrackDto> tracks = trackRepository
                .findByAlbumIdAndStatusOrderByCreatedAtAsc(id, TrackStatus.ACTIVE, pageable)
                .map(TrackDto::from);

        return new AlbumDetailDto(AlbumDto.from(album), PagedResponse.from(tracks));
    }

    private Pageable boundedPage(int page, int size, Sort sort) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        return sort.isSorted()
                ? PageRequest.of(safePage, safeSize, sort)
                : PageRequest.of(safePage, safeSize);
    }
}
