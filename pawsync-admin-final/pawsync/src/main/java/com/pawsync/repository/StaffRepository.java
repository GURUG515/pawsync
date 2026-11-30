package com.pawsync.repository;

import com.pawsync.domain.entity.StaffEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface StaffRepository extends JpaRepository<StaffEntity, String> {
    List<StaffEntity> findByTenantIdOrderByStatusAscNameAsc(String tenantId);
    Optional<StaffEntity> findByIdAndTenantId(String id, String tenantId);
    boolean existsByTenantIdAndEmailIgnoreCase(String tenantId, String email);
    boolean existsByTenantIdAndEmailIgnoreCaseAndIdNot(String tenantId, String email, String id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM StaffEntity s WHERE s.id = :id AND s.tenantId = :tenantId")
    Optional<StaffEntity> findByIdAndTenantIdForUpdate(@Param("id") String id, @Param("tenantId") String tenantId);
}
