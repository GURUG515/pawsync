import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateStaffEligibility,
  intervalsOverlap,
  validateAvailabilityWindows,
} from './availability';
import { localDateTimeToUtcIso, getLocalDateTimeParts } from './timezone';
import { Booking, Service, Staff, StaffAvailability } from './types';

const TENANT_ID = 'tenant_happypaws';
const TZ = 'America/Los_Angeles';

const FULL_GROOMING: Service = {
  id: 'svc_full_grooming',
  tenantId: TENANT_ID,
  name: 'Full Grooming',
  description: 'Full grooming package',
  category: 'Grooming',
  durationMinutes: 90,
  price: 75,
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const JOHN: Staff = {
  id: 'staff_john',
  tenantId: TENANT_ID,
  userId: null,
  name: 'John Smith',
  email: 'john@happypaws.test',
  phone: '555-0101',
  roleTitle: 'Senior Groomer',
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

// Monday 2026-11-30 (dayOfWeek = 1)
const MONDAY_DATE = '2026-11-30';

const JOHN_WINDOWS: StaffAvailability[] = [
  {
    id: 'av_1',
    tenantId: TENANT_ID,
    staffId: JOHN.id,
    dayOfWeek: 1, // Monday
    startTime: '09:00',
    endTime: '18:00',
    type: 'AVAILABLE',
  },
  {
    id: 'av_2',
    tenantId: TENANT_ID,
    staffId: JOHN.id,
    dayOfWeek: 1,
    startTime: '13:00',
    endTime: '14:00',
    type: 'BREAK',
  },
];

test('intervalsOverlap allows touching boundaries and catches overlaps', () => {
  assert.equal(intervalsOverlap(9 * 60, 10.5 * 60, 10.5 * 60, 12 * 60), false);
  assert.equal(intervalsOverlap(9 * 60, 10.5 * 60, 10 * 60, 12 * 60), true);
  assert.equal(intervalsOverlap(10 * 60, 11 * 60, 10 * 60, 11 * 60), true);
});

test('timezone conversion converts tenant local time to UTC and back accurately', () => {
  const utc = localDateTimeToUtcIso(MONDAY_DATE, '09:00', TZ);
  const local = getLocalDateTimeParts(utc, TZ);
  assert.equal(local.dateStr, MONDAY_DATE);
  assert.equal(local.timeStr, '09:00');
  assert.equal(local.dayOfWeek, 1);
});

test('eligible staff is returned for a valid 90-minute slot inside working hours', () => {
  const slotUtc = localDateTimeToUtcIso(MONDAY_DATE, '09:00', TZ);
  const res = evaluateStaffEligibility({
    tenantId: TENANT_ID,
    staff: JOHN,
    assignedServiceIds: [FULL_GROOMING.id],
    service: FULL_GROOMING,
    availabilityWindows: JOHN_WINDOWS,
    existingBookings: [],
    slotStartUtc: slotUtc,
    timezone: TZ,
  });
  assert.equal(res.eligible, true);
});

test('slot exceeding working hours is excluded (17:00 + 90m = 18:30 > 18:00)', () => {
  const slotUtc = localDateTimeToUtcIso(MONDAY_DATE, '17:00', TZ);
  const res = evaluateStaffEligibility({
    tenantId: TENANT_ID,
    staff: JOHN,
    assignedServiceIds: [FULL_GROOMING.id],
    service: FULL_GROOMING,
    availabilityWindows: JOHN_WINDOWS,
    existingBookings: [],
    slotStartUtc: slotUtc,
    timezone: TZ,
  });
  assert.equal(res.eligible, false);
  assert.match(res.reason ?? '', /working hours/i);
});

test('slot crossing a break is excluded (12:00 + 90m = 13:30 crosses 13:00-14:00 break)', () => {
  const slotUtc = localDateTimeToUtcIso(MONDAY_DATE, '12:00', TZ);
  const res = evaluateStaffEligibility({
    tenantId: TENANT_ID,
    staff: JOHN,
    assignedServiceIds: [FULL_GROOMING.id],
    service: FULL_GROOMING,
    availabilityWindows: JOHN_WINDOWS,
    existingBookings: [],
    slotStartUtc: slotUtc,
    timezone: TZ,
  });
  assert.equal(res.eligible, false);
  assert.match(res.reason ?? '', /break/i);
});

test('booked slot is excluded while touching boundary slot is allowed', () => {
  const existingBooking: Booking = {
    id: 'bk_1',
    tenantId: TENANT_ID,
    serviceId: FULL_GROOMING.id,
    staffId: JOHN.id,
    startAt: localDateTimeToUtcIso(MONDAY_DATE, '10:30', TZ),
    endAt: localDateTimeToUtcIso(MONDAY_DATE, '12:00', TZ),
    status: 'CONFIRMED',
    customerName: 'Alex',
    customerPhone: null,
    petName: 'Bruno',
    petBreed: null,
    notes: null,
    cancellationReason: null,
    createdByUserId: 'user_1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  // Overlapping slot 10:00 -> 11:30 must be rejected
  const overlapSlot = localDateTimeToUtcIso(MONDAY_DATE, '10:00', TZ);
  const resOverlap = evaluateStaffEligibility({
    tenantId: TENANT_ID,
    staff: JOHN,
    assignedServiceIds: [FULL_GROOMING.id],
    service: FULL_GROOMING,
    availabilityWindows: JOHN_WINDOWS,
    existingBookings: [existingBooking],
    slotStartUtc: overlapSlot,
    timezone: TZ,
  });
  assert.equal(resOverlap.eligible, false);

  // Touching boundary 09:00 -> 10:30 ends exactly when 10:30 starts -> allowed!
  const touchingSlot = localDateTimeToUtcIso(MONDAY_DATE, '09:00', TZ);
  const resTouching = evaluateStaffEligibility({
    tenantId: TENANT_ID,
    staff: JOHN,
    assignedServiceIds: [FULL_GROOMING.id],
    service: FULL_GROOMING,
    availabilityWindows: JOHN_WINDOWS,
    existingBookings: [existingBooking],
    slotStartUtc: touchingSlot,
    timezone: TZ,
  });
  assert.equal(resTouching.eligible, true);
});

test('cancelled booking frees the slot again', () => {
  const cancelledBooking: Booking = {
    id: 'bk_cancelled',
    tenantId: TENANT_ID,
    serviceId: FULL_GROOMING.id,
    staffId: JOHN.id,
    startAt: localDateTimeToUtcIso(MONDAY_DATE, '10:30', TZ),
    endAt: localDateTimeToUtcIso(MONDAY_DATE, '12:00', TZ),
    status: 'CANCELLED',
    customerName: 'Alex',
    customerPhone: null,
    petName: 'Bruno',
    petBreed: null,
    notes: null,
    cancellationReason: 'Customer rescheduled',
    createdByUserId: 'user_1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const slotUtc = localDateTimeToUtcIso(MONDAY_DATE, '10:30', TZ);
  const res = evaluateStaffEligibility({
    tenantId: TENANT_ID,
    staff: JOHN,
    assignedServiceIds: [FULL_GROOMING.id],
    service: FULL_GROOMING,
    availabilityWindows: JOHN_WINDOWS,
    existingBookings: [cancelledBooking],
    slotStartUtc: slotUtc,
    timezone: TZ,
  });
  assert.equal(res.eligible, true);
});

test('inactive staff, unassigned staff, inactive service, and cross-tenant resources are rejected', () => {
  const slotUtc = localDateTimeToUtcIso(MONDAY_DATE, '09:00', TZ);

  assert.equal(
    evaluateStaffEligibility({
      tenantId: TENANT_ID,
      staff: { ...JOHN, status: 'INACTIVE' },
      assignedServiceIds: [FULL_GROOMING.id],
      service: FULL_GROOMING,
      availabilityWindows: JOHN_WINDOWS,
      existingBookings: [],
      slotStartUtc: slotUtc,
      timezone: TZ,
    }).eligible,
    false
  );

  assert.equal(
    evaluateStaffEligibility({
      tenantId: TENANT_ID,
      staff: JOHN,
      assignedServiceIds: [],
      service: FULL_GROOMING,
      availabilityWindows: JOHN_WINDOWS,
      existingBookings: [],
      slotStartUtc: slotUtc,
      timezone: TZ,
    }).eligible,
    false
  );

  assert.equal(
    evaluateStaffEligibility({
      tenantId: TENANT_ID,
      staff: JOHN,
      assignedServiceIds: [FULL_GROOMING.id],
      service: { ...FULL_GROOMING, status: 'INACTIVE' },
      availabilityWindows: JOHN_WINDOWS,
      existingBookings: [],
      slotStartUtc: slotUtc,
      timezone: TZ,
    }).eligible,
    false
  );

  assert.equal(
    evaluateStaffEligibility({
      tenantId: 'tenant_pawsplay',
      staff: JOHN,
      assignedServiceIds: [FULL_GROOMING.id],
      service: FULL_GROOMING,
      availabilityWindows: JOHN_WINDOWS,
      existingBookings: [],
      slotStartUtc: slotUtc,
      timezone: TZ,
    }).eligible,
    false
  );
});

test('validateAvailabilityWindows rejects overlapping available windows on the same day', () => {
  const res = validateAvailabilityWindows([
    { dayOfWeek: 1, startTime: '09:00', endTime: '13:00', type: 'AVAILABLE' },
    { dayOfWeek: 1, startTime: '12:00', endTime: '17:00', type: 'AVAILABLE' },
  ]);
  assert.equal(res.valid, false);
  assert.match(res.error ?? '', /overlapping/i);

  // Non-overlapping split shift is valid
  const splitRes = validateAvailabilityWindows([
    { dayOfWeek: 1, startTime: '09:00', endTime: '12:00', type: 'AVAILABLE' },
    { dayOfWeek: 1, startTime: '13:00', endTime: '18:00', type: 'AVAILABLE' },
  ]);
  assert.equal(splitRes.valid, true);
});
