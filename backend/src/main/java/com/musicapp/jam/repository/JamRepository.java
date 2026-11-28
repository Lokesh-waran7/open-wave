package com.musicapp.jam.repository;

import com.musicapp.jam.model.JamEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface JamRepository extends JpaRepository<JamEntity, UUID> {
    Optional<JamEntity> findByCode(String code);
    boolean existsByCode(String code);
}
