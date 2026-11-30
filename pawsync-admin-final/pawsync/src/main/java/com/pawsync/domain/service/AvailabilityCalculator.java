package com.pawsync.domain.service;

import com.pawsync.domain.entity.BookingEntity;
import com.pawsync.domain.entity.ServiceEntity;
import com.pawsync.domain.entity.StaffAvailabilityEntity;
import com.pawsync.domain.entity.StaffEntity;
import com.pawsync.domain.enums.AvailabilityType;
import com.pawsync.domain.enums.BookingStatus;
import com.pawsync.domain.enums.EntityStatus;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

public final class AvailabilityCalculator {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    private AvailabilityCalculator() {}

    public record WindowInput(int dayOfWeek, String startTime, String endTime, AvailabilityType type) {}

    public record EligibilityResult(boolean eligible, String reason) {
        public static EligibilityResult ok() { return new EligibilityResult(true, null); }
        public static EligibilityResult fail(String reason) { return new EligibilityResult(false, reason); }
    }

    public static int toJsDayOfWeek(LocalDate date) {
        // java.time DayOfWeek: 1=Mon..7=Sun -> normalize to 0=Sun..6=Sat
        return date.getDayOfWeek().getValue() % 7;
    }

    public static int parseMinutes(String hhmm) {
        if ("24:00".equals(hhmm)) return 1440;
        LocalTime t = LocalTime.parse(hhmm, HH_MM);
        return t.getHour() * 60 + t.getMinute();
    }

    /**
     * Half-open interval overlap [startA, endA) vs [startB, endB).
     * Touching boundaries do NOT conflict.
     */
    public static boolean intervalsOverlap(long startA, long endA, long startB, long endB) {
        return startA < endB && startB < endA;
    }

    public static boolean instantsOverlap(Instant startA, Instant endA, Instant startB, Instant endB) {
        return startA.isBefore(endB) && startB.isBefore(endA);
    }

    public static Optional<String> validateAvailabilityWindows(List<WindowInput> windows) {
        Map<Integer, List<int[]>> availableByDay = new HashMap<>();
        Map<Integer, List<int[]>> breaksByDay = new HashMap<>();

        for (WindowInput w : windows) {
            if (w.dayOfWeek() < 0 || w.dayOfWeek() > 6) {
                return Optional.of("Invalid dayOfWeek: " + w.dayOfWeek());
            }
            int start;
            int end;
            try {
                start = parseMinutes(w.startTime());
                end = parseMinutes(w.endTime());
            } catch (Exception ex) {
                return Optional.of("Invalid time format (expected HH:mm): " + w.startTime() + " - " + w.endTime());
            }
            if (start >= end) {
                return Optional.of("startTime must be before endTime");
            }

            Map<Integer, List<int[]>> bucket = w.type() == AvailabilityType.AVAILABLE ? availableByDay : breaksByDay;
            List<int[]> list = bucket.computeIfAbsent(w.dayOfWeek(), k -> new ArrayList<>());
            for (int[] existing : list) {
                if (intervalsOverlap(start, end, existing[0], existing[1])) {
                    return Optional.of("Overlapping " + w.type().name().toLowerCase() + " windows on dayOfWeek=" + w.dayOfWeek());
                }
            }
            list.add(new int[]{start, end});
        }

        for (Map.Entry<Integer, List<int[]>> entry : breaksByDay.entrySet()) {
            List<int[]> avails = availableByDay.getOrDefault(entry.getKey(), List.of());
            for (int[] br : entry.getValue()) {
                boolean covered = avails.stream().anyMatch(av -> av[0] <= br[0] && br[1] <= av[1]);
                if (!covered) {
                    return Optional.of("Break window must fall inside an available working window on dayOfWeek=" + entry.getKey());
                }
            }
        }
        return Optional.empty();
    }

    public static EligibilityResult evaluateEligibility(
            String tenantId,
            StaffEntity staff,
            Set<String> assignedServiceIds,
            ServiceEntity service,
            List<StaffAvailabilityEntity> windows,
            List<BookingEntity> existingBookings,
            Instant slotStartUtc,
            ZoneId tenantZone
    ) {
        if (!Objects.equals(staff.getTenantId(), tenantId) || !Objects.equals(service.getTenantId(), tenantId)) {
            return EligibilityResult.fail("Cross-tenant resource mismatch");
        }
        if (service.getStatus() != EntityStatus.ACTIVE) {
            return EligibilityResult.fail("Service is inactive");
        }
        if (staff.getStatus() != EntityStatus.ACTIVE) {
            return EligibilityResult.fail("Staff member is inactive");
        }
        if (!assignedServiceIds.contains(service.getId())) {
            return EligibilityResult.fail("Staff member is not assigned to this service");
        }
        if (service.getDurationMinutes() <= 0) {
            return EligibilityResult.fail("Service duration must be positive");
        }

        Instant slotEndUtc = slotStartUtc.plus(Duration.ofMinutes(service.getDurationMinutes()));
        ZonedDateTime startLocal = slotStartUtc.atZone(tenantZone);
        ZonedDateTime endMinusOneLocal = slotEndUtc.minusNanos(1).atZone(tenantZone);

        if (!startLocal.toLocalDate().equals(endMinusOneLocal.toLocalDate())) {
            return EligibilityResult.fail("Slot crosses local midnight outside working hours");
        }

        int dow = toJsDayOfWeek(startLocal.toLocalDate());
        int slotStartMin = startLocal.getHour() * 60 + startLocal.getMinute();
        int slotEndMin = slotStartMin + service.getDurationMinutes();

        List<StaffAvailabilityEntity> dayWindows = windows.stream()
                .filter(w -> Objects.equals(w.getStaffId(), staff.getId()) && w.getDayOfWeek() == dow)
                .toList();

        boolean fitsWorkingWindow = dayWindows.stream()
                .filter(w -> w.getType() == AvailabilityType.AVAILABLE)
                .anyMatch(w -> parseMinutes(w.getStartTime()) <= slotStartMin && slotEndMin <= parseMinutes(w.getEndTime()));

        if (!fitsWorkingWindow) {
            return EligibilityResult.fail("Slot falls outside staff working hours");
        }

        boolean crossesBreak = dayWindows.stream()
                .filter(w -> w.getType() == AvailabilityType.BREAK)
                .anyMatch(b -> intervalsOverlap(slotStartMin, slotEndMin, parseMinutes(b.getStartTime()), parseMinutes(b.getEndTime())));

        if (crossesBreak) {
            return EligibilityResult.fail("Slot overlaps a staff break or unavailable period");
        }

        boolean hasBookingConflict = existingBookings.stream()
                .filter(b -> Objects.equals(b.getStaffId(), staff.getId()))
                .filter(b -> b.getStatus() != BookingStatus.CANCELLED)
                .anyMatch(b -> instantsOverlap(slotStartUtc, slotEndUtc, b.getStartAt(), b.getEndAt()));

        if (hasBookingConflict) {
            return EligibilityResult.fail("Slot overlaps an existing booking");
        }

        return EligibilityResult.ok();
    }
}
