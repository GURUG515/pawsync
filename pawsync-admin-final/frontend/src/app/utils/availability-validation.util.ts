import { AvailabilityWindowInput } from '../models/domain.models';

export function parseHhMmToMinutes(hhmm: string): number {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) {
    throw new Error(`Invalid time "${hhmm}" (expected HH:mm)`);
  }
  const [h, m] = hhmm.split(':').map(Number);
  if (h < 0 || h > 24 || m < 0 || m > 59 || (h === 24 && m !== 0)) {
    throw new Error(`Time out of range "${hhmm}"`);
  }
  return h * 60 + m;
}

export function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function validateAvailabilityWindowsClient(windows: AvailabilityWindowInput[]): string | null {
  const availByDay = new Map<number, Array<{ start: number; end: number }>>();
  const breakByDay = new Map<number, Array<{ start: number; end: number }>>();

  for (const w of windows) {
    if (w.dayOfWeek < 0 || w.dayOfWeek > 6) {
      return `Invalid dayOfWeek: ${w.dayOfWeek}`;
    }
    let start: number;
    let end: number;
    try {
      start = parseHhMmToMinutes(w.startTime);
      end = parseHhMmToMinutes(w.endTime);
    } catch (err) {
      return err instanceof Error ? err.message : 'Invalid HH:mm window';
    }
    if (start >= end) {
      return 'Working or break start time must be strictly before end time.';
    }

    const bucket = w.type === 'AVAILABLE' ? availByDay : breakByDay;
    const list = bucket.get(w.dayOfWeek) ?? [];
    for (const ex of list) {
      if (intervalsOverlap(start, end, ex.start, ex.end)) {
        return `Overlapping ${w.type.toLowerCase()} windows detected on day ${w.dayOfWeek}.`;
      }
    }
    list.push({ start, end });
    bucket.set(w.dayOfWeek, list);
  }

  for (const [day, breaks] of breakByDay.entries()) {
    const avails = availByDay.get(day) ?? [];
    for (const br of breaks) {
      const covered = avails.some((av) => av.start <= br.start && br.end <= av.end);
      if (!covered) {
        return `Break window on day ${day} must fall inside a working hours window.`;
      }
    }
  }

  return null;
}
