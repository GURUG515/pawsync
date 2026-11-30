export interface LocalDateTimeParts {
  dateStr: string; // YYYY-MM-DD
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  hour: number;
  minute: number;
  minutesFromMidnight: number;
  timeStr: string; // HH:mm
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function getLocalDateTimeParts(
  utcInput: string | number | Date,
  timeZone: string
): LocalDateTimeParts {
  const date = utcInput instanceof Date ? utcInput : new Date(utcInput);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid UTC timestamp: ${String(utcInput)}`);
  }
  const parts = getFormatter(timeZone).formatToParts(date);
  const lookup: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      lookup[p.type] = p.value;
    }
  }
  const year = lookup.year;
  const month = lookup.month;
  const day = lookup.day;
  const hour = Number(lookup.hour) % 24;
  const minute = Number(lookup.minute);
  const dayOfWeek = WEEKDAY_MAP[lookup.weekday] ?? 0;

  return {
    dateStr: `${year}-${month}-${day}`,
    dayOfWeek,
    hour,
    minute,
    minutesFromMidnight: hour * 60 + minute,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

/**
 * Converts a wall-clock date (YYYY-MM-DD) and time (HH:mm) in the tenant's IANA timezone
 * into a canonical UTC ISO-8601 string.
 */
export function localDateTimeToUtcIso(
  dateStr: string,
  timeStr: string,
  timeZone: string
): string {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr);
  if (!dateMatch) {
    throw new Error(`Invalid local date format (expected YYYY-MM-DD): ${dateStr}`);
  }
  if (!timeMatch) {
    throw new Error(`Invalid local time format (expected HH:mm): ${timeStr}`);
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  const desiredAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  // Two-pass offset refinement handles DST transitions accurately.
  let candidateMs = desiredAsUtcMs;
  for (let i = 0; i < 2; i++) {
    const local = getLocalDateTimeParts(candidateMs, timeZone);
    const [ly, lm, ld] = local.dateStr.split('-').map(Number);
    const localAsUtcMs = Date.UTC(ly, lm - 1, ld, local.hour, local.minute, 0, 0);
    const diff = desiredAsUtcMs - localAsUtcMs;
    candidateMs += diff;
    if (diff === 0) break;
  }

  return new Date(candidateMs).toISOString();
}

export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getWeekStartDateStr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return addDaysToDateStr(dateStr, diffToMonday);
}
