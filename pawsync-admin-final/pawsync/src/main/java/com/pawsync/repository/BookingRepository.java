package com.pawsync.repository;

import com.pawsync.domain.entity.BookingEntity;
import com.pawsync.domain.enums.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface BookingRepository extends JpaRepository<BookingEntity, String> {
    List<BookingEntity> findByTenantIdOrderByStartAtAsc(String tenantId);

    Optional<BookingEntity> findByIdAndTenantId(String id, String tenantId);

    List<BookingEntity> findByTenantIdAndStaffIdAndStatusNot(String tenantId, String staffId, BookingStatus excludedStatus);

    @Query("""
    SELECT b FROM BookingEntity b
    WHERE b.tenantId = :tenantId
      AND (cast(:fromInstant as timestamp) IS NULL OR b.endAt > :fromInstant)
      AND (cast(:toInstant as timestamp) IS NULL OR b.startAt < :toInstant)
      AND (cast(:serviceId as string) IS NULL OR b.serviceId = :serviceId)
      AND (cast(:staffId as string) IS NULL OR b.staffId = :staffId)
      AND (cast(:status as string) IS NULL OR b.status = :status)
    ORDER BY b.startAt
""")
    List<BookingEntity> searchBookings(
            @Param("tenantId") String tenantId,
            @Param("fromInstant") Instant fromInstant,
            @Param("toInstant") Instant toInstant,
            @Param("serviceId") String serviceId,
            @Param("staffId") String staffId,
            @Param("status") BookingStatus status
    );
}
