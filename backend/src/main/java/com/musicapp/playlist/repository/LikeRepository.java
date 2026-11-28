package com.musicapp.playlist.repository;

import com.musicapp.catalog.model.TrackStatus;
import com.musicapp.playlist.model.Like;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface LikeRepository extends JpaRepository<Like, Like.UserTrackId> {

    @EntityGraph(attributePaths = {"track", "track.artist", "track.album"})
    Page<Like> findByIdUserIdAndTrackStatusOrderByCreatedAtDesc(UUID userId, TrackStatus status, Pageable pageable);
}
