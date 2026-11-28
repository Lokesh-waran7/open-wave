package com.musicapp.playlist.model;

import com.musicapp.catalog.model.Track;
import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "likes")
public class Like {

    @EmbeddedId
    private UserTrackId id;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("trackId")
    @JoinColumn(name = "track_id", nullable = false)
    private Track track;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public UserTrackId getId() { return id; }
    public void setId(UserTrackId id) { this.id = id; }
    public Track getTrack() { return track; }
    public void setTrack(Track track) { this.track = track; }
    public Instant getCreatedAt() { return createdAt; }

    @Embeddable
    public static class UserTrackId implements Serializable {
        @Column(name = "user_id")
        private UUID userId;

        @Column(name = "track_id")
        private UUID trackId;

        public UserTrackId() {}

        public UserTrackId(UUID userId, UUID trackId) {
            this.userId = userId;
            this.trackId = trackId;
        }

        public UUID getUserId() { return userId; }
        public UUID getTrackId() { return trackId; }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof UserTrackId that)) return false;
            return Objects.equals(userId, that.userId) && Objects.equals(trackId, that.trackId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(userId, trackId);
        }
    }
}
