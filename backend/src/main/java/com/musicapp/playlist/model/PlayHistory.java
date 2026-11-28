package com.musicapp.playlist.model;

import com.musicapp.catalog.model.Track;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "play_history")
public class PlayHistory {

    @Id
    private UUID id;

    @Column(name = "user_id")
    private UUID userId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "track_id", nullable = false)
    private Track track;

    @Column(name = "played_at", nullable = false)
    private Instant playedAt;

    @Column(length = 120)
    private String device;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (playedAt == null) playedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public Track getTrack() { return track; }
    public void setTrack(Track track) { this.track = track; }
    public Instant getPlayedAt() { return playedAt; }
    public void setPlayedAt(Instant playedAt) { this.playedAt = playedAt; }
    public String getDevice() { return device; }
    public void setDevice(String device) { this.device = device; }
}
