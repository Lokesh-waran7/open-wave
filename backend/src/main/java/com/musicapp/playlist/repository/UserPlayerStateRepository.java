package com.musicapp.playlist.repository;

import com.musicapp.playlist.model.UserPlayerState;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface UserPlayerStateRepository extends JpaRepository<UserPlayerState, UUID> {
}
