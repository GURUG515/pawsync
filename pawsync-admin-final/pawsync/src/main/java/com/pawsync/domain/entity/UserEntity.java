package com.pawsync.domain.entity;

import com.pawsync.domain.enums.EntityStatus;
import com.pawsync.domain.enums.Role;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users")
public class UserEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "tenant_id", nullable = false, length = 64)
    private String tenantId;

    @Column(name = "okta_subject", nullable = false, unique = true, length = 160)
    private String oktaSubject;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(nullable = false, length = 160)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private Role role;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private EntityStatus status;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public UserEntity() {}

    public UserEntity(String id, String tenantId, String oktaSubject, String email, String name, Role role, EntityStatus status, Instant createdAt) {
        this.id = id;
        this.tenantId = tenantId;
        this.oktaSubject = oktaSubject;
        this.email = email;
        this.name = name;
        this.role = role;
        this.status = status;
        this.createdAt = createdAt;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getOktaSubject() { return oktaSubject; }
    public void setOktaSubject(String oktaSubject) { this.oktaSubject = oktaSubject; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }
    public EntityStatus getStatus() { return status; }
    public void setStatus(EntityStatus status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
