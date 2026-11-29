package com.musicapp.catalog.service;

import com.musicapp.catalog.dto.*;
import com.musicapp.catalog.model.Album;
import com.musicapp.catalog.model.Artist;
import com.musicapp.catalog.model.ContentType;
import com.musicapp.catalog.model.Track;
import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.catalog.repository.AlbumRepository;
import com.musicapp.catalog.repository.ArtistRepository;
import com.musicapp.catalog.repository.TrackRepository;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.common.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@Transactional(readOnly = true)
public class CatalogService {

    private static final int MAX_PAGE_SIZE = 50;

    private final TrackRepository trackRepository;
    private final ArtistRepository artistRepository;
    private final AlbumRepository albumRepository;
    private final Set<String> genreDenylist;
    private final long genreMinCount;
    private final int genreMaxPills;

    public CatalogService(
            TrackRepository trackRepository,
            ArtistRepository artistRepository,
            AlbumRepository albumRepository
    ) {
        this(trackRepository, artistRepository, albumRepository,
                "intro,logo,loop,production,idm,sfx,jingle,stinger,background", 1L, 12);
    }

    @Autowired
    public CatalogService(
            TrackRepository trackRepository,
            ArtistRepository artistRepository,
            AlbumRepository albumRepository,
            @Value("${openwave.catalog.genre-denylist:intro,logo,loop,production,idm,sfx,jingle,stinger,background}") String genreDenylistRaw,
            @Value("${openwave.catalog.genre-min-count:2}") long genreMinCount,
            @Value("${openwave.catalog.genre-max-pills:12}") int genreMaxPills
    ) {
        this.trackRepository = trackRepository;
        this.artistRepository = artistRepository;
        this.albumRepository = albumRepository;
        this.genreDenylist = parseDenylist(genreDenylistRaw);
        this.genreMinCount = Math.max(1L, genreMinCount);
        this.genreMaxPills = Math.max(1, genreMaxPills);
    }

    @Cacheable(value = "home", key = "#page + '-' + #size")
    public HomeResponse getHome(int page, int size) {
        Pageable pageable = boundedPage(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<TrackDto> featuredTracks = trackRepository
                .findByStatusAndContentTypeOrderByCreatedAtDesc(TrackStatus.ACTIVE, ContentType.MUSIC, pageable)
                .map(TrackDto::from);
        Page<AlbumDto> newReleases = albumRepository
                .findAll(boundedPage(page, Math.min(size, 20), Sort.by(Sort.Direction.DESC, "releaseDate")))
                .map(AlbumDto::from);
        List<String> genres = computeTopGenres(trackRepository.findGenreCounts(TrackStatus.ACTIVE, ContentType.MUSIC));
        Page<TrackDto> tamilTracks = trackRepository
                .findByStatusAndContentTypeAndLanguageIgnoreCaseOrderByCreatedAtDesc(
                        TrackStatus.ACTIVE,
                        ContentType.MUSIC,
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
        return listTracks(genre, null, null, page, size);
    }

    public PagedResponse<TrackDto> listTracks(String genre, String language, int page, int size) {
        return listTracks(genre, language, null, page, size);
    }

    @Cacheable(value = "tracks", key = "(#genre != null ? #genre : 'all') + '-' + (#language != null ? #language : 'all') + '-' + (#contentType != null ? #contentType : 'MUSIC') + '-' + #page + '-' + #size")
    public PagedResponse<TrackDto> listTracks(String genre, String language, String contentType, int page, int size) {
        Pageable pageable = boundedPage(page, size, Sort.unsorted());
        boolean hasGenre = genre != null && !genre.isBlank();
        boolean hasLanguage = language != null && !language.isBlank();
        ContentType ct = parseContentTypeOrDefault(contentType, ContentType.MUSIC);
        Page<Track> result;
        if (ct == null) {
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
        } else {
            if (hasGenre && hasLanguage) {
                result = trackRepository.findByStatusAndContentTypeAndGenreIgnoreCaseAndLanguageIgnoreCaseOrderByCreatedAtDesc(
                        TrackStatus.ACTIVE, ct, genre.trim(), language.trim(), pageable);
            } else if (hasGenre) {
                result = trackRepository.findByStatusAndContentTypeAndGenreIgnoreCaseOrderByCreatedAtDesc(
                        TrackStatus.ACTIVE, ct, genre.trim(), pageable);
            } else if (hasLanguage) {
                result = trackRepository.findByStatusAndContentTypeAndLanguageIgnoreCaseOrderByCreatedAtDesc(
                        TrackStatus.ACTIVE, ct, language.trim(), pageable);
            } else {
                result = trackRepository.findByStatusAndContentTypeOrderByCreatedAtDesc(TrackStatus.ACTIVE, ct, pageable);
            }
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
        return search(query, null, null, page, size);
    }

    public SearchResponse search(String query, String language, int page, int size) {
        return search(query, language, null, page, size);
    }

    @Cacheable(value = "search", key = "#query.toLowerCase() + '-' + (#language != null ? #language.toLowerCase() : 'all') + '-' + (#contentType != null ? #contentType.toUpperCase() : 'ALL') + '-' + #page + '-' + #size")
    public SearchResponse search(String query, String language, String contentType, int page, int size) {
        String trimmed = query == null ? "" : query.trim();
        if (trimmed.isEmpty()) {
            throw new IllegalArgumentException("Search query 'q' must not be blank");
        }
        String langFilter = (language == null || language.isBlank()) ? "" : language.trim();
        ContentType ct = parseContentTypeOrDefault(contentType, null);
        String ctFilter = ct != null ? ct.name() : "";
        Pageable pageable = boundedPage(page, size, Sort.unsorted());
        Page<TrackDto> tracks = trackRepository.searchFullText(trimmed, langFilter, ctFilter, pageable).map(TrackDto::from);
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

    private List<String> computeTopGenres(List<Object[]> rawCounts) {
        if (rawCounts == null || rawCounts.isEmpty()) {
            return List.of();
        }
        Map<String, Long> mergedCounts = new HashMap<>();
        Map<String, String> displayByLower = new HashMap<>();
        for (Object[] row : rawCounts) {
            if (row == null || row.length < 2 || row[0] == null || row[1] == null) continue;
            String raw = row[0].toString().trim();
            if (raw.isEmpty()) continue;
            String lower = raw.toLowerCase(Locale.ROOT);
            if (genreDenylist.contains(lower)) continue;
            long count = ((Number) row[1]).longValue();
            mergedCounts.merge(lower, count, Long::sum);
            displayByLower.putIfAbsent(lower, Character.toUpperCase(lower.charAt(0)) + lower.substring(1));
        }

        return mergedCounts.entrySet().stream()
                .filter(e -> e.getValue() >= genreMinCount)
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed()
                        .thenComparing(Map.Entry.comparingByKey()))
                .limit(genreMaxPills)
                .map(e -> displayByLower.get(e.getKey()))
                .toList();
    }

    private static Set<String> parseDenylist(String raw) {
        if (raw == null || raw.isBlank()) return Set.of();
        Set<String> set = new HashSet<>();
        for (String part : raw.split(",")) {
            String trimmed = part.trim().toLowerCase(Locale.ROOT);
            if (!trimmed.isEmpty()) {
                set.add(trimmed);
            }
        }
        return Set.copyOf(set);
    }

    private static ContentType parseContentTypeOrDefault(String raw, ContentType defaultValue) {
        if (raw == null || raw.isBlank()) return defaultValue;
        String norm = raw.trim().toUpperCase(Locale.ROOT);
        if ("ALL".equals(norm)) return null;
        try {
            return ContentType.valueOf(norm);
        } catch (IllegalArgumentException ex) {
            return defaultValue;
        }
    }

    private Pageable boundedPage(int page, int size, Sort sort) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        return sort.isSorted()
                ? PageRequest.of(safePage, safeSize, sort)
                : PageRequest.of(safePage, safeSize);
    }
}
