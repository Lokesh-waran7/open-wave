package com.musicapp.playlist.repository;

import com.musicapp.playlist.model.PlaylistTrack;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PlaylistTrackRepository extends JpaRepository<PlaylistTrack, PlaylistTrack.PlaylistTrackId> {

    @EntityGraph(attributePaths = {"track", "track.artist", "track.album"})
    List<PlaylistTrack> findByIdPlaylistIdOrderByPositionAsc(UUID playlistId);

    long countByIdPlaylistId(UUID playlistId);

    void deleteByIdPlaylistIdAndIdTrackId(UUID playlistId, UUID trackId);
}
