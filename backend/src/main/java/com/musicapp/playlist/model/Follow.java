package com.musicapp.playlist.model;

import com.musicapp.catalog.model.Artist;
import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "follows")
public class Follow {

    @EmbeddedId
    private UserArtistId id;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("artistId")
    @JoinColumn(name = "artist_id", nullable = false)
    private Artist artist;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public UserArtistId getId() { return id; }
    public void setId(UserArtistId id) { this.id = id; }
    public Artist getArtist() { return artist; }
    public void setArtist(Artist artist) { this.artist = artist; }
    public Instant getCreatedAt() { return createdAt; }

    @Embeddable
    public static class UserArtistId implements Serializable {
        @Column(name = "user_id")
        private UUID userId;

        @Column(name = "artist_id")
        private UUID artistId;

        public UserArtistId() {}

        public UserArtistId(UUID userId, UUID artistId) {
            this.userId = userId;
            this.artistId = artistId;
        }

        public UUID getUserId() { return userId; }
        public UUID getArtistId() { return artistId; }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof UserArtistId that)) return false;
            return Objects.equals(userId, that.userId) && Objects.equals(artistId, that.artistId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(userId, artistId);
        }
    }
}
