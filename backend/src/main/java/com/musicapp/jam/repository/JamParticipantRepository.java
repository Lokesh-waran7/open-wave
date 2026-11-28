package com.musicapp.jam.repository;

import com.musicapp.jam.model.JamParticipantEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface JamParticipantRepository extends JpaRepository<JamParticipantEntity, UUID> {
    List<JamParticipantEntity> findByJamIdAndLeftAtIsNull(UUID jamId);
}
