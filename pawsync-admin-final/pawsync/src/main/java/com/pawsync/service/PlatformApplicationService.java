package com.pawsync.service;

import com.pawsync.api.error.ApiException;
import com.pawsync.domain.entity.*;
import com.pawsync.domain.enums.AvailabilityType;
import com.pawsync.domain.enums.BookingStatus;
import com.pawsync.domain.enums.EntityStatus;
import com.pawsync.domain.service.AvailabilityCalculator;
import com.pawsync.repository.*;
import com.pawsync.security.AuthenticatedUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class PlatformApplicationService {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    private final ServiceRepository serviceRepository;
    private final StaffRepository staffRepository;
    private final ServiceStaffRepository serviceStaffRepository;
    private final StaffAvailabilityRepository availabilityRepository;
    private final BookingRepository bookingRepository;

    public PlatformApplicationService(
            ServiceRepository serviceRepository,
            StaffRepository staffRepository,
            ServiceStaffRepository serviceStaffRepository,
            StaffAvailabilityRepository availabilityRepository,
            BookingRepository bookingRepository
    ) {
        this.serviceRepository = serviceRepository;
        this.staffRepository = staffRepository;
        this.serviceStaffRepository = serviceStaffRepository;
        this.availabilityRepository = availabilityRepository;
        this.bookingRepository = bookingRepository;
    }

    public record ServiceDto(
            String id,
            String tenantId,
            String name,
            String description,
            String category,
            int durationMinutes,
            BigDecimal price,
            EntityStatus status,
            List<String> assignedStaffIds,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record StaffDto(
            String id,
            String tenantId,
            String userId,
            String name,
            String email,
            String phone,
            String roleTitle,
            EntityStatus status,
            List<String> assignedServiceIds,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record BookingDto(
            String id,
            String tenantId,
            String serviceId,
            String staffId,
            Instant startAt,
            Instant endAt,
            BookingStatus status,
            String customerName,
            String customerPhone,
            String petName,
            String petBreed,
            String notes,
            String cancellationReason,
            String createdByUserId,
            Instant createdAt,
            Instant updatedAt,
            String serviceName,
            String serviceCategory,
            Integer serviceDurationMinutes,
            BigDecimal servicePrice,
            String staffName,
            String staffRoleTitle
    ) {}

    public record SlotSummaryDto(
            Instant startAt,
            Instant endAt,
            String localDate,
            String localTime,
            List<Map<String, String>> eligibleStaff,
            long bookedCount,
            boolean isWithinAnyWorkingHours,
            boolean isBreakForFilteredStaff
    ) {}

    // ---------------- SERVICES ----------------

    @Transactional(readOnly = true)
    public List<ServiceDto> listServices(AuthenticatedUser ctx) {
        List<ServiceEntity> rows = serviceRepository.findByTenantIdOrderByStatusAscNameAsc(ctx.tenantId());
        Map<String, List<String>> byService = serviceStaffRepository.findByTenantId(ctx.tenantId()).stream()
                .collect(Collectors.groupingBy(
                        ServiceStaffEntity::getServiceId,
                        Collectors.mapping(ServiceStaffEntity::getStaffId, Collectors.toList())
                ));
        return rows.stream().map(s -> toServiceDto(s, byService.getOrDefault(s.getId(), List.of()))).toList();
    }

    @Transactional(readOnly = true)
    public ServiceDto getServiceById(AuthenticatedUser ctx, String serviceId) {
        ServiceEntity svc = serviceRepository.findByIdAndTenantId(serviceId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Service not found"));
        List<String> assigned = serviceStaffRepository.findByTenantIdAndServiceId(ctx.tenantId(), serviceId)
                .stream().map(ServiceStaffEntity::getStaffId).toList();
        return toServiceDto(svc, assigned);
    }

    @Transactional
    public ServiceDto createService(
            AuthenticatedUser ctx,
            String name,
            String description,
            String category,
            int durationMinutes,
            BigDecimal price,
            EntityStatus status,
            List<String> assignedStaffIds
    ) {
        if (name == null || name.isBlank()) throw ApiException.badRequest("Service name is required");
        if (category == null || category.isBlank()) throw ApiException.badRequest("Service category is required");
        if (durationMinutes <= 0 || durationMinutes > 720) throw ApiException.badRequest("durationMinutes must be 1..720");
        if (price == null || price.compareTo(BigDecimal.ZERO) < 0) throw ApiException.badRequest("price must be non-negative");

        Instant now = Instant.now();
        ServiceEntity entity = new ServiceEntity();
        entity.setId("svc_" + UUID.randomUUID().toString().substring(0, 8));
        entity.setTenantId(ctx.tenantId());
        entity.setName(name.trim());
        entity.setDescription(description != null && !description.isBlank() ? description.trim() : null);
        entity.setCategory(category.trim());
        entity.setDurationMinutes(durationMinutes);
        entity.setPrice(price.setScale(2, RoundingMode.HALF_UP));
        entity.setStatus(status != null ? status : EntityStatus.ACTIVE);
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        serviceRepository.save(entity);

        if (assignedStaffIds != null) {
            for (String staffId : new LinkedHashSet<>(assignedStaffIds)) {
                staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                        .orElseThrow(() -> ApiException.notFound("Staff member not found"));
                serviceStaffRepository.save(new ServiceStaffEntity(ctx.tenantId(), entity.getId(), staffId, now));
            }
        }
        return getServiceById(ctx, entity.getId());
    }

    @Transactional
    public ServiceDto updateService(
            AuthenticatedUser ctx,
            String serviceId,
            String name,
            String description,
            String category,
            Integer durationMinutes,
            BigDecimal price,
            EntityStatus status,
            List<String> assignedStaffIds
    ) {
        ServiceEntity svc = serviceRepository.findByIdAndTenantId(serviceId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Service not found"));

        if (name != null) {
            if (name.isBlank()) throw ApiException.badRequest("Service name cannot be blank");
            svc.setName(name.trim());
        }
        if (description != null) {
            svc.setDescription(description.isBlank() ? null : description.trim());
        }
        if (category != null) {
            if (category.isBlank()) throw ApiException.badRequest("Service category cannot be blank");
            svc.setCategory(category.trim());
        }
        if (durationMinutes != null) {
            if (durationMinutes <= 0 || durationMinutes > 720) throw ApiException.badRequest("durationMinutes must be 1..720");
            svc.setDurationMinutes(durationMinutes);
        }
        if (price != null) {
            if (price.compareTo(BigDecimal.ZERO) < 0) throw ApiException.badRequest("price must be non-negative");
            svc.setPrice(price.setScale(2, RoundingMode.HALF_UP));
        }
        if (status != null) {
            svc.setStatus(status);
        }
        svc.setUpdatedAt(Instant.now());
        serviceRepository.save(svc);

        if (assignedStaffIds != null) {
            serviceStaffRepository.deleteByTenantIdAndServiceId(ctx.tenantId(), serviceId);
            Instant now = Instant.now();
            for (String staffId : new LinkedHashSet<>(assignedStaffIds)) {
                staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                        .orElseThrow(() -> ApiException.notFound("Staff member not found"));
                serviceStaffRepository.save(new ServiceStaffEntity(ctx.tenantId(), serviceId, staffId, now));
            }
        }
        return getServiceById(ctx, serviceId);
    }

    @Transactional
    public ServiceDto deactivateService(AuthenticatedUser ctx, String serviceId) {
        return updateService(ctx, serviceId, null, null, null, null, null, EntityStatus.INACTIVE, null);
    }

    // ---------------- STAFF & AVAILABILITY ----------------

    @Transactional(readOnly = true)
    public List<StaffDto> listStaff(AuthenticatedUser ctx) {
        List<StaffEntity> rows = staffRepository.findByTenantIdOrderByStatusAscNameAsc(ctx.tenantId());
        Map<String, List<String>> byStaff = serviceStaffRepository.findByTenantId(ctx.tenantId()).stream()
                .collect(Collectors.groupingBy(
                        ServiceStaffEntity::getStaffId,
                        Collectors.mapping(ServiceStaffEntity::getServiceId, Collectors.toList())
                ));
        return rows.stream().map(st -> toStaffDto(st, byStaff.getOrDefault(st.getId(), List.of()))).toList();
    }

    @Transactional(readOnly = true)
    public StaffDto getStaffById(AuthenticatedUser ctx, String staffId) {
        StaffEntity staff = staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Staff member not found"));
        List<String> assigned = serviceStaffRepository.findByTenantIdAndStaffId(ctx.tenantId(), staffId)
                .stream().map(ServiceStaffEntity::getServiceId).toList();
        return toStaffDto(staff, assigned);
    }

    @Transactional
    public StaffDto createStaff(
            AuthenticatedUser ctx,
            String name,
            String email,
            String phone,
            String roleTitle,
            EntityStatus status,
            List<String> assignedServiceIds
    ) {
        if (name == null || name.isBlank()) throw ApiException.badRequest("Staff name is required");
        if (email == null || !email.contains("@")) throw ApiException.badRequest("Valid staff email is required");
        if (roleTitle == null || roleTitle.isBlank()) throw ApiException.badRequest("roleTitle is required");

        String normalizedEmail = email.trim().toLowerCase();
        if (staffRepository.existsByTenantIdAndEmailIgnoreCase(ctx.tenantId(), normalizedEmail)) {
            throw ApiException.conflict("Staff member with this email already exists");
        }

        Instant now = Instant.now();
        StaffEntity entity = new StaffEntity();
        entity.setId("stf_" + UUID.randomUUID().toString().substring(0, 8));
        entity.setTenantId(ctx.tenantId());
        entity.setName(name.trim());
        entity.setEmail(normalizedEmail);
        entity.setPhone(phone != null && !phone.isBlank() ? phone.trim() : null);
        entity.setRoleTitle(roleTitle.trim());
        entity.setStatus(status != null ? status : EntityStatus.ACTIVE);
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);
        staffRepository.save(entity);

        if (assignedServiceIds != null) {
            for (String svcId : new LinkedHashSet<>(assignedServiceIds)) {
                serviceRepository.findByIdAndTenantId(svcId, ctx.tenantId())
                        .orElseThrow(() -> ApiException.notFound("Service not found"));
                serviceStaffRepository.save(new ServiceStaffEntity(ctx.tenantId(), svcId, entity.getId(), now));
            }
        }
        return getStaffById(ctx, entity.getId());
    }

    @Transactional
    public StaffDto updateStaff(
            AuthenticatedUser ctx,
            String staffId,
            String name,
            String email,
            String phone,
            String roleTitle,
            EntityStatus status,
            List<String> assignedServiceIds
    ) {
        StaffEntity staff = staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Staff member not found"));

        if (name != null) {
            if (name.isBlank()) throw ApiException.badRequest("Staff name cannot be blank");
            staff.setName(name.trim());
        }
        if (email != null) {
            String normalizedEmail = email.trim().toLowerCase();
            if (!normalizedEmail.contains("@")) throw ApiException.badRequest("Valid email is required");
            if (staffRepository.existsByTenantIdAndEmailIgnoreCaseAndIdNot(ctx.tenantId(), normalizedEmail, staffId)) {
                throw ApiException.conflict("Email already used by another staff member");
            }
            staff.setEmail(normalizedEmail);
        }
        if (phone != null) staff.setPhone(phone.isBlank() ? null : phone.trim());
        if (roleTitle != null) staff.setRoleTitle(roleTitle.trim());
        if (status != null) staff.setStatus(status);
        staff.setUpdatedAt(Instant.now());
        staffRepository.save(staff);

        if (assignedServiceIds != null) {
            serviceStaffRepository.deleteByTenantIdAndStaffId(ctx.tenantId(), staffId);
            Instant now = Instant.now();
            for (String svcId : new LinkedHashSet<>(assignedServiceIds)) {
                serviceRepository.findByIdAndTenantId(svcId, ctx.tenantId())
                        .orElseThrow(() -> ApiException.notFound("Service not found"));
                serviceStaffRepository.save(new ServiceStaffEntity(ctx.tenantId(), svcId, staffId, now));
            }
        }
        return getStaffById(ctx, staffId);
    }

    @Transactional
    public void assignStaffToService(AuthenticatedUser ctx, String serviceId, String staffId) {
        serviceRepository.findByIdAndTenantId(serviceId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Service not found"));
        staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Staff member not found"));
        serviceStaffRepository.save(new ServiceStaffEntity(ctx.tenantId(), serviceId, staffId, Instant.now()));
    }

    @Transactional
    public void removeStaffFromService(AuthenticatedUser ctx, String serviceId, String staffId) {
        serviceRepository.findByIdAndTenantId(serviceId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Service not found"));
        staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Staff member not found"));
        serviceStaffRepository.deleteByTenantIdAndServiceIdAndStaffId(ctx.tenantId(), serviceId, staffId);
    }

    @Transactional(readOnly = true)
    public List<StaffAvailabilityEntity> getStaffAvailability(AuthenticatedUser ctx, String staffId) {
        staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Staff member not found"));
        return availabilityRepository.findByTenantIdAndStaffIdOrderByDayOfWeekAscTypeAscStartTimeAsc(ctx.tenantId(), staffId);
    }

    @Transactional(readOnly = true)
    public List<StaffAvailabilityEntity> listAllAvailability(AuthenticatedUser ctx) {
        return availabilityRepository.findByTenantIdOrderByStaffIdAscDayOfWeekAscTypeAscStartTimeAsc(ctx.tenantId());
    }

    @Transactional
    public List<StaffAvailabilityEntity> replaceStaffAvailability(
            AuthenticatedUser ctx,
            String staffId,
            List<AvailabilityCalculator.WindowInput> windows
    ) {
        staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Staff member not found"));

        Optional<String> validationError = AvailabilityCalculator.validateAvailabilityWindows(windows);
        if (validationError.isPresent()) {
            throw ApiException.unprocessable("INVALID_AVAILABILITY_WINDOWS", validationError.get());
        }

        availabilityRepository.deleteByTenantIdAndStaffId(ctx.tenantId(), staffId);
        List<StaffAvailabilityEntity> entities = windows.stream()
                .map(w -> new StaffAvailabilityEntity(
                        "av_" + UUID.randomUUID().toString().substring(0, 8),
                        ctx.tenantId(),
                        staffId,
                        w.dayOfWeek(),
                        w.startTime(),
                        w.endTime(),
                        w.type()
                ))
                .toList();
        availabilityRepository.saveAll(entities);
        return getStaffAvailability(ctx, staffId);
    }

    // ---------------- AVAILABILITY QUERY & BOOKINGS ----------------

    @Transactional(readOnly = true)
    public List<StaffDto> getEligibleStaffForSlot(AuthenticatedUser ctx, String serviceId, Instant startAt) {
        ServiceEntity service = serviceRepository.findByIdAndTenantId(serviceId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Service not found"));
        if (service.getStatus() != EntityStatus.ACTIVE) {
            return List.of();
        }

        List<StaffEntity> staffList = staffRepository.findByTenantIdOrderByStatusAscNameAsc(ctx.tenantId());
        Map<String, Set<String>> servicesByStaff = serviceStaffRepository.findByTenantId(ctx.tenantId()).stream()
                .collect(Collectors.groupingBy(
                        ServiceStaffEntity::getStaffId,
                        Collectors.mapping(ServiceStaffEntity::getServiceId, Collectors.toSet())
                ));
        Map<String, List<StaffAvailabilityEntity>> windowsByStaff = listAllAvailability(ctx).stream()
                .collect(Collectors.groupingBy(StaffAvailabilityEntity::getStaffId));

        Instant from = startAt.minus(Duration.ofHours(24));
        Instant to = startAt.plus(Duration.ofHours(24));
        List<BookingEntity> bookings = bookingRepository.searchBookings(ctx.tenantId(), from, to, null, null, null);

        return staffList.stream()
                .filter(st -> AvailabilityCalculator.evaluateEligibility(
                        ctx.tenantId(),
                        st,
                        servicesByStaff.getOrDefault(st.getId(), Set.of()),
                        service,
                        windowsByStaff.getOrDefault(st.getId(), List.of()),
                        bookings,
                        startAt,
                        ctx.tenantTimezone()
                ).eligible())
                .map(st -> toStaffDto(st, List.copyOf(servicesByStaff.getOrDefault(st.getId(), Set.of()))))
                .toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getCalendarSlots(
            AuthenticatedUser ctx,
            LocalDate startDate,
            int days,
            String serviceId,
            String staffId
    ) {
        int clampedDays = Math.min(Math.max(days, 1), 14);
        ServiceDto serviceDto = getServiceById(ctx, serviceId);
        ServiceEntity service = serviceRepository.findByIdAndTenantId(serviceId, ctx.tenantId()).orElseThrow();

        if (staffId != null && !staffId.isBlank()) {
            staffRepository.findByIdAndTenantId(staffId, ctx.tenantId())
                    .orElseThrow(() -> ApiException.notFound("Staff member not found"));
        }

        List<StaffEntity> staffList = staffRepository.findByTenantIdOrderByStatusAscNameAsc(ctx.tenantId());
        List<StaffEntity> targetStaff = (staffId != null && !staffId.isBlank())
                ? staffList.stream().filter(s -> s.getId().equals(staffId)).toList()
                : staffList;

        Map<String, Set<String>> servicesByStaff = serviceStaffRepository.findByTenantId(ctx.tenantId()).stream()
                .collect(Collectors.groupingBy(
                        ServiceStaffEntity::getStaffId,
                        Collectors.mapping(ServiceStaffEntity::getServiceId, Collectors.toSet())
                ));
        Map<String, List<StaffAvailabilityEntity>> windowsByStaff = listAllAvailability(ctx).stream()
                .collect(Collectors.groupingBy(StaffAvailabilityEntity::getStaffId));

        Instant fromUtc = startDate.atStartOfDay(ctx.tenantTimezone()).toInstant().minus(Duration.ofHours(24));
        Instant toUtc = startDate.plusDays(clampedDays + 1L).atStartOfDay(ctx.tenantTimezone()).toInstant().plus(Duration.ofHours(24));
        List<BookingEntity> bookings = bookingRepository.searchBookings(ctx.tenantId(), fromUtc, toUtc, null, null, null);

        List<Map<String, Object>> resultDays = new ArrayList<>();
        for (int i = 0; i < clampedDays; i++) {
            LocalDate day = startDate.plusDays(i);
            int dow = AvailabilityCalculator.toJsDayOfWeek(day);
            List<SlotSummaryDto> slots = new ArrayList<>();

            for (int min = 8 * 60; min < 20 * 60; min += 30) {
                LocalTime lt = LocalTime.of(min / 60, min % 60);
                Instant slotStart = ZonedDateTime.of(day, lt, ctx.tenantTimezone()).toInstant();
                Instant slotEnd = slotStart.plus(Duration.ofMinutes(service.getDurationMinutes()));
                Instant stepEnd = slotStart.plus(Duration.ofMinutes(30));

                List<Map<String, String>> eligibleStaff = new ArrayList<>();
                boolean withinAny = false;
                boolean isBreakFiltered = false;

                for (StaffEntity st : targetStaff) {
                    List<StaffAvailabilityEntity> stWindows = windowsByStaff.getOrDefault(st.getId(), List.of())
                            .stream().filter(w -> w.getDayOfWeek() == dow).toList();

                    if (st.getStatus() == EntityStatus.ACTIVE) {
                        int finalMin = min;
                        boolean fitsStep = stWindows.stream()
                                .filter(w -> w.getType() == AvailabilityType.AVAILABLE)
                                .anyMatch(w -> AvailabilityCalculator.parseMinutes(w.getStartTime()) <= finalMin
                                        && finalMin + 30 <= AvailabilityCalculator.parseMinutes(w.getEndTime()));
                        if (fitsStep) withinAny = true;
                    }

                    if (staffId != null && !staffId.isBlank()) {
                        int finalMin = min;
                        boolean crossesBreak = stWindows.stream()
                                .filter(w -> w.getType() == AvailabilityType.BREAK)
                                .anyMatch(b -> AvailabilityCalculator.intervalsOverlap(
                                        finalMin, finalMin + 30,
                                        AvailabilityCalculator.parseMinutes(b.getStartTime()),
                                        AvailabilityCalculator.parseMinutes(b.getEndTime())
                                ));
                        if (crossesBreak) isBreakFiltered = true;
                    }

                    if (AvailabilityCalculator.evaluateEligibility(
                            ctx.tenantId(),
                            st,
                            servicesByStaff.getOrDefault(st.getId(), Set.of()),
                            service,
                            stWindows,
                            bookings,
                            slotStart,
                            ctx.tenantTimezone()
                    ).eligible()) {
                        eligibleStaff.add(Map.of("id", st.getId(), "name", st.getName(), "roleTitle", st.getRoleTitle()));
                    }
                }

                long bookedCount = bookings.stream()
                        .filter(b -> b.getStatus() != BookingStatus.CANCELLED)
                        .filter(b -> staffId == null || staffId.isBlank() || b.getStaffId().equals(staffId))
                        .filter(b -> AvailabilityCalculator.instantsOverlap(slotStart, stepEnd, b.getStartAt(), b.getEndAt()))
                        .count();

                slots.add(new SlotSummaryDto(
                        slotStart,
                        slotEnd,
                        day.toString(),
                        lt.format(HH_MM),
                        eligibleStaff,
                        bookedCount,
                        withinAny,
                        isBreakFiltered
                ));
            }
            resultDays.add(Map.of("dateStr", day.toString(), "slots", slots));
        }

        return Map.of("service", serviceDto, "days", resultDays);
    }

    /**
     * Concurrency-safe booking creation.
     * Acquires PESSIMISTIC_WRITE (SELECT ... FOR UPDATE) lock on the target staff row
     * so simultaneous booking attempts for the same staff member serialize cleanly.
     */
    @Transactional
    public BookingDto createBooking(
            AuthenticatedUser ctx,
            String serviceId,
            String staffId,
            Instant startAt,
            String customerName,
            String customerPhone,
            String petName,
            String petBreed,
            String notes
    ) {
        if (customerName == null || customerName.isBlank()) {
            throw ApiException.badRequest("customerName is required");
        }
        if (serviceId == null || staffId == null || startAt == null) {
            throw ApiException.badRequest("serviceId, staffId, and startAt are required");
        }

        ServiceEntity service = serviceRepository.findByIdAndTenantId(serviceId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Service not found"));
        if (service.getStatus() != EntityStatus.ACTIVE) {
            throw ApiException.unprocessable("SERVICE_INACTIVE", "Inactive services cannot be booked");
        }

        // Acquire row-level pessimistic lock on the staff record for concurrency serialization
        StaffEntity staff = staffRepository.findByIdAndTenantIdForUpdate(staffId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Staff member not found"));
        if (staff.getStatus() != EntityStatus.ACTIVE) {
            throw ApiException.unprocessable("STAFF_INACTIVE", "Inactive staff members cannot be booked");
        }

        Set<String> assignedServiceIds = serviceStaffRepository.findByTenantIdAndStaffId(ctx.tenantId(), staffId)
                .stream().map(ServiceStaffEntity::getServiceId).collect(Collectors.toSet());
        List<StaffAvailabilityEntity> windows = availabilityRepository
                .findByTenantIdAndStaffIdOrderByDayOfWeekAscTypeAscStartTimeAsc(ctx.tenantId(), staffId);
        List<BookingEntity> activeBookings = bookingRepository
                .findByTenantIdAndStaffIdAndStatusNot(ctx.tenantId(), staffId, BookingStatus.CANCELLED);

        AvailabilityCalculator.EligibilityResult check = AvailabilityCalculator.evaluateEligibility(
                ctx.tenantId(),
                staff,
                assignedServiceIds,
                service,
                windows,
                activeBookings,
                startAt,
                ctx.tenantTimezone()
        );

        if (!check.eligible()) {
            if (check.reason() != null && check.reason().toLowerCase().contains("existing booking")) {
                throw ApiException.conflict(staff.getName() + " is already booked for an overlapping slot");
            }
            throw ApiException.unprocessable("SLOT_UNAVAILABLE", check.reason());
        }

        Instant now = Instant.now();
        BookingEntity booking = new BookingEntity();
        booking.setId("bk_" + UUID.randomUUID().toString().substring(0, 8));
        booking.setTenantId(ctx.tenantId());
        booking.setServiceId(service.getId());
        booking.setStaffId(staff.getId());
        booking.setStartAt(startAt);
        booking.setEndAt(startAt.plus(Duration.ofMinutes(service.getDurationMinutes())));
        booking.setStatus(BookingStatus.CONFIRMED);
        booking.setCustomerName(customerName.trim());
        booking.setCustomerPhone(customerPhone != null && !customerPhone.isBlank() ? customerPhone.trim() : null);
        booking.setPetName(petName != null && !petName.isBlank() ? petName.trim() : null);
        booking.setPetBreed(petBreed != null && !petBreed.isBlank() ? petBreed.trim() : null);
        booking.setNotes(notes != null && !notes.isBlank() ? notes.trim() : null);
        booking.setCreatedByUserId(ctx.userId());
        booking.setCreatedAt(now);
        booking.setUpdatedAt(now);

        bookingRepository.save(booking);
        return toBookingDto(booking, service, staff);
    }

    @Transactional(readOnly = true)
    public List<BookingDto> listBookings(
            AuthenticatedUser ctx,
            Instant from,
            Instant to,
            String serviceId,
            String staffId,
            BookingStatus status
    ) {
        List<BookingEntity> bookings = bookingRepository.searchBookings(ctx.tenantId(), from, to, serviceId, staffId, status);
        Map<String, ServiceEntity> svcMap = serviceRepository.findByTenantIdOrderByStatusAscNameAsc(ctx.tenantId())
                .stream().collect(Collectors.toMap(ServiceEntity::getId, s -> s));
        Map<String, StaffEntity> staffMap = staffRepository.findByTenantIdOrderByStatusAscNameAsc(ctx.tenantId())
                .stream().collect(Collectors.toMap(StaffEntity::getId, s -> s));

        return bookings.stream()
                .map(b -> toBookingDto(b, svcMap.get(b.getServiceId()), staffMap.get(b.getStaffId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public BookingDto getBookingById(AuthenticatedUser ctx, String bookingId) {
        BookingEntity booking = bookingRepository.findByIdAndTenantId(bookingId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Booking not found"));
        ServiceEntity svc = serviceRepository.findByIdAndTenantId(booking.getServiceId(), ctx.tenantId()).orElse(null);
        StaffEntity st = staffRepository.findByIdAndTenantId(booking.getStaffId(), ctx.tenantId()).orElse(null);
        return toBookingDto(booking, svc, st);
    }

    @Transactional
    public BookingDto cancelBooking(AuthenticatedUser ctx, String bookingId, String reason) {
        BookingEntity booking = bookingRepository.findByIdAndTenantId(bookingId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Booking not found"));
        if (booking.getStatus() != BookingStatus.CANCELLED) {
            booking.setStatus(BookingStatus.CANCELLED);
            booking.setCancellationReason(reason != null && !reason.isBlank() ? reason.trim() : "Cancelled by admin");
            booking.setUpdatedAt(Instant.now());
            bookingRepository.save(booking);
        }
        return getBookingById(ctx, bookingId);
    }

    @Transactional
    public BookingDto completeBooking(AuthenticatedUser ctx, String bookingId) {
        BookingEntity booking = bookingRepository.findByIdAndTenantId(bookingId, ctx.tenantId())
                .orElseThrow(() -> ApiException.notFound("Booking not found"));
        if (booking.getStatus() == BookingStatus.CANCELLED) {
            throw ApiException.unprocessable("BOOKING_CANCELLED", "Cancelled bookings cannot be marked completed");
        }
        booking.setStatus(BookingStatus.COMPLETED);
        booking.setUpdatedAt(Instant.now());
        bookingRepository.save(booking);
        return getBookingById(ctx, bookingId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getDashboardSummary(AuthenticatedUser ctx) {
        List<ServiceDto> services = listServices(ctx);
        List<StaffDto> staff = listStaff(ctx);
        List<BookingDto> bookings = listBookings(ctx, null, null, null, null, null);
        LocalDate todayLocal = Instant.now().atZone(ctx.tenantTimezone()).toLocalDate();

        List<BookingDto> todaysBookings = bookings.stream()
                .filter(b -> b.status() != BookingStatus.CANCELLED)
                .filter(b -> b.startAt().atZone(ctx.tenantTimezone()).toLocalDate().equals(todayLocal))
                .toList();

        Instant now = Instant.now();
        List<BookingDto> upcomingBookings = bookings.stream()
                .filter(b -> b.status() == BookingStatus.CONFIRMED && !b.endAt().isBefore(now))
                .limit(8)
                .toList();

        Map<String, Object> stats = Map.of(
                "totalBookings", bookings.stream().filter(b -> b.status() != BookingStatus.CANCELLED).count(),
                "todaysBookingsCount", todaysBookings.size(),
                "activeStaffCount", staff.stream().filter(s -> s.status() == EntityStatus.ACTIVE).count(),
                "totalStaffCount", staff.size(),
                "activeServicesCount", services.stream().filter(s -> s.status() == EntityStatus.ACTIVE).count(),
                "totalServicesCount", services.size()
        );

        return Map.of(
                "todayLocal", todayLocal.toString(),
                "tenantTimezone", ctx.tenantTimezone().getId(),
                "stats", stats,
                "todaysBookings", todaysBookings,
                "upcomingBookings", upcomingBookings
        );
    }

    private ServiceDto toServiceDto(ServiceEntity s, List<String> assignedStaffIds) {
        return new ServiceDto(
                s.getId(), s.getTenantId(), s.getName(), s.getDescription(), s.getCategory(),
                s.getDurationMinutes(), s.getPrice(), s.getStatus(), assignedStaffIds,
                s.getCreatedAt(), s.getUpdatedAt()
        );
    }

    private StaffDto toStaffDto(StaffEntity st, List<String> assignedServiceIds) {
        return new StaffDto(
                st.getId(), st.getTenantId(), st.getUserId(), st.getName(), st.getEmail(),
                st.getPhone(), st.getRoleTitle(), st.getStatus(), assignedServiceIds,
                st.getCreatedAt(), st.getUpdatedAt()
        );
    }

    private BookingDto toBookingDto(BookingEntity b, ServiceEntity svc, StaffEntity st) {
        return new BookingDto(
                b.getId(), b.getTenantId(), b.getServiceId(), b.getStaffId(),
                b.getStartAt(), b.getEndAt(), b.getStatus(),
                b.getCustomerName(), b.getCustomerPhone(), b.getPetName(), b.getPetBreed(),
                b.getNotes(), b.getCancellationReason(), b.getCreatedByUserId(),
                b.getCreatedAt(), b.getUpdatedAt(),
                svc != null ? svc.getName() : null,
                svc != null ? svc.getCategory() : null,
                svc != null ? svc.getDurationMinutes() : null,
                svc != null ? svc.getPrice() : null,
                st != null ? st.getName() : null,
                st != null ? st.getRoleTitle() : null
        );
    }
}
