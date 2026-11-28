package com.musicapp.playlist.model;

import com.musicapp.catalog.model.Track;
import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "playlist_tracks")
public class PlaylistTrack {

    @EmbeddedId
    private PlaylistTrackId id;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("trackId")
    @JoinColumn(name = "track_id", nullable = false)
    private Track track;

    @Column(nullable = false)
    private int position;

    @Column(name = "added_at", nullable = false, updatable = false)
    private Instant addedAt;

    @PrePersist
    void onCreate() {
        if (addedAt == null) addedAt = Instant.now();
    }

    public PlaylistTrackId getId() { return id; }
    public void setId(PlaylistTrackId id) { this.id = id; }
    public Track getTrack() { return track; }
    public void setTrack(Track track) { this.track = track; }
    public int getPosition() { return position; }
    public void setPosition(int position) { this.position = position; }
    public Instant getAddedAt() { return addedAt; }

    @Embeddable
    public static class PlaylistTrackId implements Serializable {
        @Column(name = "playlist_id")
        private UUID playlistId;

        @Column(name = "track_id")
        private UUID trackId;

        public PlaylistTrackId() {}

        public PlaylistTrackId(UUID playlistId, UUID trackId) {
            this.playlistId = playlistId;
            this.trackId = trackId;
        }

        public UUID getPlaylistId() { return playlistId; }
        public UUID getTrackId() { return trackId; }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof PlaylistTrackId that)) return false;
            return Objects.equals(playlistId, that.playlistId) && Objects.equals(trackId, that.trackId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(playlistId, trackId);
        }
    }
}
