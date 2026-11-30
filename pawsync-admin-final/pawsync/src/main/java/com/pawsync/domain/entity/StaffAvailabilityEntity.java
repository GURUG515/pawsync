package com.pawsync.domain.entity;

import com.pawsync.domain.enums.AvailabilityType;
import jakarta.persistence.*;

@Entity
@Table(name = "staff_availability")
public class StaffAvailabilityEntity {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "tenant_id", nullable = false, length = 64)
    private String tenantId;

    @Column(name = "staff_id", nullable = false, length = 64)
    private String staffId;

    @Column(name = "day_of_week", nullable = false)
    private int dayOfWeek;

    @Column(name = "start_time", nullable = false, length = 5)
    private String startTime;

    @Column(name = "end_time", nullable = false, length = 5)
    private String endTime;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AvailabilityType type;

    public StaffAvailabilityEntity() {}

    public StaffAvailabilityEntity(String id, String tenantId, String staffId, int dayOfWeek, String startTime, String endTime, AvailabilityType type) {
        this.id = id;
        this.tenantId = tenantId;
        this.staffId = staffId;
        this.dayOfWeek = dayOfWeek;
        this.startTime = startTime;
        this.endTime = endTime;
        this.type = type;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getStaffId() { return staffId; }
    public void setStaffId(String staffId) { this.staffId = staffId; }
    public int getDayOfWeek() { return dayOfWeek; }
    public void setDayOfWeek(int dayOfWeek) { this.dayOfWeek = dayOfWeek; }
    public String getStartTime() { return startTime; }
    public void setStartTime(String startTime) { this.startTime = startTime; }
    public String getEndTime() { return endTime; }
    public void setEndTime(String endTime) { this.endTime = endTime; }
    public AvailabilityType getType() { return type; }
    public void setType(AvailabilityType type) { this.type = type; }
}
