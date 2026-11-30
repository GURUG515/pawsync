import {
  AvailabilitySlotSummary,
  AvailabilityType,
  Booking,
  Service,
  Staff,
  StaffAvailability,
} from './types';
import { getLocalDateTimeParts, localDateTimeToUtcIso } from './timezone';

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function parseTimeToMinutes(timeStr: string): number {
  if (timeStr === '24:00') {
    return 1440;
  }
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr);
  if (!match) {
    throw new Error(`Invalid time format '${timeStr}'. Expected HH:mm.`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTimeStr(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Half-open interval overlap check: [startA, endA) overlaps [startB, endB).
 * Touching boundaries (e.g. ending at 10:30 and starting at 10:30) do NOT overlap.
 */
export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean {
  return startA < endB && startB < endA;
}

export interface AvailabilityWindowInput {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  type: AvailabilityType;
}

export interface AvailabilityValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates a staff member's weekly availability windows:
 * - dayOfWeek must be 0..6
 * - startTime < endTime
 * - Overlapping AVAILABLE windows on the same day are rejected
 * - Overlapping BREAK windows on the same day are rejected
 * - Every BREAK window must sit inside an AVAILABLE window on the same day
 */
export function validateAvailabilityWindows(
  windows: AvailabilityWindowInput[]
): AvailabilityValidationResult {
  const availableByDay = new Map<number, Array<{ start: number; end: number }>>();
  const breakByDay = new Map<number, Array<{ start: number; end: number }>>();

  for (const w of windows) {
    if (!Number.isInteger(w.dayOfWeek) || w.dayOfWeek < 0 || w.dayOfWeek > 6) {
      return { valid: false, error: `Invalid dayOfWeek: ${w.dayOfWeek}` };
    }
    if (w.type !== 'AVAILABLE' && w.type !== 'BREAK') {
      return { valid: false, error: `Invalid availability type: ${w.type}` };
    }

    let start: number;
    let end: number;
    try {
      start = parseTimeToMinutes(w.startTime);
      end = parseTimeToMinutes(w.endTime);
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Invalid time format',
      };
    }

    if (start >= end) {
      return {
        valid: false,
        error: `${DAY_NAMES[w.dayOfWeek]}: startTime (${w.startTime}) must be before endTime (${w.endTime}).`,
      };
    }

    const bucket = w.type === 'AVAILABLE' ? availableByDay : breakByDay;
    const list = bucket.get(w.dayOfWeek) ?? [];
    for (const existing of list) {
      if (intervalsOverlap(start, end, existing.start, existing.end)) {
        return {
          valid: false,
          error: `${DAY_NAMES[w.dayOfWeek]}: overlapping ${w.type.toLowerCase()} windows (${w.startTime}-${w.endTime} conflicts with ${minutesToTimeStr(existing.start)}-${minutesToTimeStr(existing.end)}).`,
        };
      }
    }
    list.push({ start, end });
    bucket.set(w.dayOfWeek, list);
  }

  for (const [day, breaks] of breakByDay.entries()) {
    const availList = availableByDay.get(day) ?? [];
    for (const br of breaks) {
      const covered = availList.some((av) => av.start <= br.start && br.end <= av.end);
      if (!covered) {
        return {
          valid: false,
          error: `${DAY_NAMES[day]}: break ${minutesToTimeStr(br.start)}-${minutesToTimeStr(br.end)} must fall within an available working window.`,
        };
      }
    }
  }

  return { valid: true };
}

export interface StaffEligibilityInput {
  tenantId: string;
  staff: Staff;
  assignedServiceIds: string[];
  service: Service;
  availabilityWindows: StaffAvailability[];
  existingBookings: Booking[];
  slotStartUtc: string;
  timezone: string;
}

export interface StaffEligibilityResult {
  eligible: boolean;
  reason?: string;
}

/**
 * Core Business Rule:
 * Eligible Staff =
 *   Same Tenant
 *   AND Active Service
 *   AND Active Staff
 *   AND Assigned Service
 *   AND Within Working Hours (entire service duration fits)
 *   AND No Break/Unavailable Period
 *   AND No Overlapping Active Booking
 */
export function evaluateStaffEligibility(
  input: StaffEligibilityInput
): StaffEligibilityResult {
  const {
    tenantId,
    staff,
    assignedServiceIds,
    service,
    availabilityWindows,
    existingBookings,
    slotStartUtc,
    timezone,
  } = input;

  if (staff.tenantId !== tenantId || service.tenantId !== tenantId) {
    return { eligible: false, reason: 'Cross-tenant resource mismatch' };
  }

  if (service.status !== 'ACTIVE') {
    return { eligible: false, reason: 'Service is inactive' };
  }

  if (staff.status !== 'ACTIVE') {
    return { eligible: false, reason: 'Staff member is inactive' };
  }

  if (!assignedServiceIds.includes(service.id)) {
    return { eligible: false, reason: 'Staff member is not assigned to this service' };
  }

  const slotStartMs = Date.parse(slotStartUtc);
  if (Number.isNaN(slotStartMs)) {
    return { eligible: false, reason: 'Invalid start timestamp' };
  }

  if (!Number.isInteger(service.durationMinutes) || service.durationMinutes <= 0) {
    return { eligible: false, reason: 'Service duration must be positive' };
  }

  const slotEndMs = slotStartMs + service.durationMinutes * 60_000;
  const startLocal = getLocalDateTimeParts(slotStartMs, timezone);
  const endMinusOneLocal = getLocalDateTimeParts(slotEndMs - 1, timezone);

  // Entire duration must stay within the same local working day
  if (startLocal.dateStr !== endMinusOneLocal.dateStr) {
    return { eligible: false, reason: 'Slot crosses local midnight outside working hours' };
  }

  const slotStartMin = startLocal.minutesFromMidnight;
  const slotEndMin = slotStartMin + service.durationMinutes;

  const dayWindows = availabilityWindows.filter(
    (w) => w.staffId === staff.id && w.dayOfWeek === startLocal.dayOfWeek
  );

  const availableWindows = dayWindows.filter((w) => w.type === 'AVAILABLE');
  const breakWindows = dayWindows.filter((w) => w.type === 'BREAK');

  const fitsWorkingWindow = availableWindows.some((w) => {
    const wStart = parseTimeToMinutes(w.startTime);
    const wEnd = parseTimeToMinutes(w.endTime);
    return wStart <= slotStartMin && slotEndMin <= wEnd;
  });

  if (!fitsWorkingWindow) {
    return { eligible: false, reason: 'Slot falls outside staff working hours' };
  }

  const crossesBreak = breakWindows.some((b) => {
    const bStart = parseTimeToMinutes(b.startTime);
    const bEnd = parseTimeToMinutes(b.endTime);
    return intervalsOverlap(slotStartMin, slotEndMin, bStart, bEnd);
  });

  if (crossesBreak) {
    return { eligible: false, reason: 'Slot overlaps a staff break or unavailable period' };
  }

  const hasBookingConflict = existingBookings.some((b) => {
    if (b.staffId !== staff.id) return false;
    if (b.status === 'CANCELLED') return false;
    const bStartMs = Date.parse(b.startAt);
    const bEndMs = Date.parse(b.endAt);
    return intervalsOverlap(slotStartMs, slotEndMs, bStartMs, bEndMs);
  });

  if (hasBookingConflict) {
    return { eligible: false, reason: 'Slot overlaps an existing booking' };
  }

  return { eligible: true };
}

export interface DaySlotsGenerationInput {
  tenantId: string;
  dateStr: string;
  timezone: string;
  service: Service;
  staffList: Staff[];
  assignmentsByStaff: Map<string, string[]>;
  availabilityByStaff: Map<string, StaffAvailability[]>;
  bookings: Booking[];
  filteredStaffId?: string;
  gridStartHour?: number;
  gridEndHour?: number;
  stepMinutes?: number;
}

export function generateDaySlots(input: DaySlotsGenerationInput): AvailabilitySlotSummary[] {
  const {
    tenantId,
    dateStr,
    timezone,
    service,
    staffList,
    assignmentsByStaff,
    availabilityByStaff,
    bookings,
    filteredStaffId,
    gridStartHour = 8,
    gridEndHour = 20,
    stepMinutes = 30,
  } = input;

  const targetStaff = filteredStaffId
    ? staffList.filter((s) => s.id === filteredStaffId)
    : staffList;

  const slots: AvailabilitySlotSummary[] = [];

  for (let min = gridStartHour * 60; min < gridEndHour * 60; min += stepMinutes) {
    const timeStr = minutesToTimeStr(min);
    const startAt = localDateTimeToUtcIso(dateStr, timeStr, timezone);
    const startMs = Date.parse(startAt);
    const endMs = startMs + service.durationMinutes * 60_000;
    const endAt = new Date(endMs).toISOString();
    const localParts = getLocalDateTimeParts(startAt, timezone);

    const eligibleStaff: Array<{ id: string; name: string; roleTitle: string }> = [];
    let isWithinAnyWorkingHours = false;
    let isBreakForFilteredStaff = false;

    for (const s of targetStaff) {
      const assigned = assignmentsByStaff.get(s.id) ?? [];
      const windows = availabilityByStaff.get(s.id) ?? [];

      const dayAvail = windows.filter(
        (w) => w.dayOfWeek === localParts.dayOfWeek && w.type === 'AVAILABLE'
      );
      const dayBreaks = windows.filter(
        (w) => w.dayOfWeek === localParts.dayOfWeek && w.type === 'BREAK'
      );

      if (
        s.status === 'ACTIVE' &&
        dayAvail.some(
          (w) =>
            parseTimeToMinutes(w.startTime) <= min &&
            min + stepMinutes <= parseTimeToMinutes(w.endTime)
        )
      ) {
        isWithinAnyWorkingHours = true;
      }

      if (
        filteredStaffId &&
        dayBreaks.some((b) =>
          intervalsOverlap(
            min,
            min + stepMinutes,
            parseTimeToMinutes(b.startTime),
            parseTimeToMinutes(b.endTime)
          )
        )
      ) {
        isBreakForFilteredStaff = true;
      }

      const res = evaluateStaffEligibility({
        tenantId,
        staff: s,
        assignedServiceIds: assigned,
        service,
        availabilityWindows: windows,
        existingBookings: bookings,
        slotStartUtc: startAt,
        timezone,
      });

      if (res.eligible) {
        eligibleStaff.push({ id: s.id, name: s.name, roleTitle: s.roleTitle });
      }
    }

    const bookedCount = bookings.filter((b) => {
      if (b.status === 'CANCELLED') return false;
      if (filteredStaffId && b.staffId !== filteredStaffId) return false;
      const bStart = Date.parse(b.startAt);
      const bEnd = Date.parse(b.endAt);
      return intervalsOverlap(startMs, startMs + stepMinutes * 60_000, bStart, bEnd);
    }).length;

    slots.push({
      startAt,
      endAt,
      localDate: dateStr,
      localTime: timeStr,
      eligibleStaff,
      bookedCount,
      isWithinAnyWorkingHours,
      isBreakForFilteredStaff,
    });
  }

  return slots;
}
