package com.musicapp.playlist.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_player_state")
public class UserPlayerState {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "queue_track_ids", nullable = false)
    private String queueTrackIds = "[]";

    @Column(name = "current_index", nullable = false)
    private int currentIndex = -1;

    @Column(name = "position_sec", nullable = false)
    private double positionSec = 0;

    @Column(nullable = false)
    private long version = 1;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public String getQueueTrackIds() { return queueTrackIds; }
    public void setQueueTrackIds(String queueTrackIds) { this.queueTrackIds = queueTrackIds; }
    public int getCurrentIndex() { return currentIndex; }
    public void setCurrentIndex(int currentIndex) { this.currentIndex = currentIndex; }
    public double getPositionSec() { return positionSec; }
    public void setPositionSec(double positionSec) { this.positionSec = positionSec; }
    public long getVersion() { return version; }
    public void setVersion(long version) { this.version = version; }
    public Instant getUpdatedAt() { return updatedAt; }
}
