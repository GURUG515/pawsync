package com.pawsync.domain.entity;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;

@Entity
@Table(name = "service_staff")
@IdClass(ServiceStaffEntity.ServiceStaffId.class)
public class ServiceStaffEntity {
    @Id
    @Column(name = "service_id", length = 64)
    private String serviceId;

    @Id
    @Column(name = "staff_id", length = 64)
    private String staffId;

    @Column(name = "tenant_id", nullable = false, length = 64)
    private String tenantId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public ServiceStaffEntity() {}

    public ServiceStaffEntity(String tenantId, String serviceId, String staffId, Instant createdAt) {
        this.tenantId = tenantId;
        this.serviceId = serviceId;
        this.staffId = staffId;
        this.createdAt = createdAt;
    }

    public String getServiceId() { return serviceId; }
    public void setServiceId(String serviceId) { this.serviceId = serviceId; }
    public String getStaffId() { return staffId; }
    public void setStaffId(String staffId) { this.staffId = staffId; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public static class ServiceStaffId implements Serializable {
        private String serviceId;
        private String staffId;

        public ServiceStaffId() {}

        public ServiceStaffId(String serviceId, String staffId) {
            this.serviceId = serviceId;
            this.staffId = staffId;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof ServiceStaffId that)) return false;
            return Objects.equals(serviceId, that.serviceId) && Objects.equals(staffId, that.staffId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(serviceId, staffId);
        }
    }
}
