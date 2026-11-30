package com.pawsync.repository;

import com.pawsync.domain.entity.StaffAvailabilityEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StaffAvailabilityRepository extends JpaRepository<StaffAvailabilityEntity, String> {
    List<StaffAvailabilityEntity> findByTenantIdOrderByStaffIdAscDayOfWeekAscTypeAscStartTimeAsc(String tenantId);
    List<StaffAvailabilityEntity> findByTenantIdAndStaffIdOrderByDayOfWeekAscTypeAscStartTimeAsc(String tenantId, String staffId);
    void deleteByTenantIdAndStaffId(String tenantId, String staffId);
}
