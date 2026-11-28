package com.musicapp.playlist.repository;

import com.musicapp.playlist.model.Follow;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface FollowRepository extends JpaRepository<Follow, Follow.UserArtistId> {

    @EntityGraph(attributePaths = {"artist"})
    Page<Follow> findByIdUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);
}
