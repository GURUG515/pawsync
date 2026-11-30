package com.pawsync.repository;

import com.pawsync.domain.entity.ServiceStaffEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ServiceStaffRepository extends JpaRepository<ServiceStaffEntity, ServiceStaffEntity.ServiceStaffId> {
    List<ServiceStaffEntity> findByTenantId(String tenantId);
    List<ServiceStaffEntity> findByTenantIdAndServiceId(String tenantId, String serviceId);
    List<ServiceStaffEntity> findByTenantIdAndStaffId(String tenantId, String staffId);
    void deleteByTenantIdAndServiceId(String tenantId, String serviceId);
    void deleteByTenantIdAndStaffId(String tenantId, String staffId);
    void deleteByTenantIdAndServiceIdAndStaffId(String tenantId, String serviceId, String staffId);
}
