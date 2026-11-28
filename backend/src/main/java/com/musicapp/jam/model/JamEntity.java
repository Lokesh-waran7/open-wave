package com.musicapp.jam.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "jams")
public class JamEntity {

    @Id
    private UUID id;

    @Column(nullable = false, unique = true, length = 12)
    private String code;

    @Column(name = "host_id", nullable = false, length = 120)
    private String hostId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private JamStatus status = JamStatus.ACTIVE;

    @Enumerated(EnumType.STRING)
    @Column(name = "control_mode", nullable = false, length = 32)
    private JamControlMode controlMode = JamControlMode.HOST_ONLY;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getHostId() { return hostId; }
    public void setHostId(String hostId) { this.hostId = hostId; }
    public JamStatus getStatus() { return status; }
    public void setStatus(JamStatus status) { this.status = status; }
    public JamControlMode getControlMode() { return controlMode; }
    public void setControlMode(JamControlMode controlMode) { this.controlMode = controlMode; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getEndedAt() { return endedAt; }
    public void setEndedAt(Instant endedAt) { this.endedAt = endedAt; }
}
