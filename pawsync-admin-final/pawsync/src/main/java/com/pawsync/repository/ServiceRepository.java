package com.pawsync.repository;

import com.pawsync.domain.entity.ServiceEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ServiceRepository extends JpaRepository<ServiceEntity, String> {
    List<ServiceEntity> findByTenantIdOrderByStatusAscNameAsc(String tenantId);
    Optional<ServiceEntity> findByIdAndTenantId(String id, String tenantId);
}
