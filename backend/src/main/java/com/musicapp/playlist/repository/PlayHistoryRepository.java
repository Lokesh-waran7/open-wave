package com.musicapp.playlist.repository;

import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.playlist.model.PlayHistory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface PlayHistoryRepository extends JpaRepository<PlayHistory, UUID> {

    @EntityGraph(attributePaths = {"track", "track.artist", "track.album"})
    Page<PlayHistory> findByUserIdAndTrackStatusOrderByPlayedAtDesc(UUID userId, TrackStatus status, Pageable pageable);
}
