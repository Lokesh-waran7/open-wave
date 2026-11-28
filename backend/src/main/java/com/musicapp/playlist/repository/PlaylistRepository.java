package com.musicapp.playlist.repository;

import com.musicapp.playlist.model.Playlist;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface PlaylistRepository extends JpaRepository<Playlist, UUID> {
    Page<Playlist> findByOwnerIdOrderByUpdatedAtDesc(UUID ownerId, Pageable pageable);
    Optional<Playlist> findByIdAndOwnerId(UUID id, UUID ownerId);
}
