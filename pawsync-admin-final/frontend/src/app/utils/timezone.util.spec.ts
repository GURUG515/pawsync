import {
  addDaysToDateStr,
  getDayOfWeekFromDateStr,
  getTenantLocalDateStr,
  getTenantLocalTimeStr,
  getWeekStartDateStr,
} from './timezone.util';
import { validateAvailabilityWindowsClient } from './availability-validation.util';

describe('Timezone & Availability Validation Utilities', () => {
  it('converts UTC instants accurately into tenant-local date and time', () => {
    const utc = '2026-04-06T16:30:00Z';
    expect(getTenantLocalDateStr(utc, 'America/Los_Angeles')).toBe('2026-04-06');
    expect(getTenantLocalTimeStr(utc, 'America/Los_Angeles')).toBe('09:30');
    expect(getTenantLocalTimeStr(utc, 'America/New_York')).toBe('12:30');
  });

  it('computes Monday week starts and day-of-week cleanly', () => {
    expect(getDayOfWeekFromDateStr('2026-04-06')).toBe(1); // Monday
    expect(getWeekStartDateStr('2026-04-08')).toBe('2026-04-06');
    expect(addDaysToDateStr('2026-04-06', 6)).toBe('2026-04-12');
  });

  it('rejects break windows outside working hours', () => {
    const err = validateAvailabilityWindowsClient([
      { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', type: 'AVAILABLE' },
      { dayOfWeek: 1, startTime: '16:30', endTime: '17:30', type: 'BREAK' },
    ]);
    expect(err).not.toBeNull();
  });

  it('accepts valid working hours with contained break window', () => {
    const err = validateAvailabilityWindowsClient([
      { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', type: 'AVAILABLE' },
      { dayOfWeek: 1, startTime: '12:00', endTime: '13:00', type: 'BREAK' },
    ]);
    expect(err).toBeNull();
  });
});
