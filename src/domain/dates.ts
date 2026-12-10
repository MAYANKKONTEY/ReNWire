/**
 * Calendar-day helpers. A "day" is an ISO date string 'YYYY-MM-DD' in the
 * user's timezone. Arithmetic is done on UTC midnights so DST never shifts a day.
 */

export type Day = string; // 'YYYY-MM-DD'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDay(s: string): s is Day {
  return DAY_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

function toUtcMs(day: Day): number {
  if (!isDay(day)) throw new Error(`Invalid day: ${day}`);
  return Date.parse(`${day}T00:00:00Z`);
}

export function addDays(day: Day, n: number): Day {
  return new Date(toUtcMs(day) + n * 86_400_000).toISOString().slice(0, 10);
}

/** b - a in whole days. */
export function diffDays(a: Day, b: Day): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / 86_400_000);
}

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export interface LocalParts {
  day: Day;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  /** 0..23 */
  hour: number;
  minute: number;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatterCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(tz, f);
  }
  return f;
}

/**
 * Local calendar parts of an instant in an IANA timezone. Falls back to the
 * device's local time if the runtime's Intl lacks timezone support.
 */
export function localParts(date: Date | string | number, tz: string): LocalParts {
  const d = date instanceof Date ? date : new Date(date);
  try {
    const parts = formatter(tz).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const hour = Number(get('hour')) % 24;
    const weekday = WEEKDAYS.indexOf(get('weekday'));
    const day = `${get('year')}-${get('month')}-${get('day')}`;
    if (!isDay(day) || weekday < 0 || Number.isNaN(hour)) throw new Error('bad parts');
    return { day, weekday, hour, minute: Number(get('minute')) };
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      weekday: d.getDay(),
      hour: d.getHours(),
      minute: d.getMinutes(),
    };
  }
}

export function localDay(date: Date | string | number, tz: string): Day {
  return localParts(date, tz).day;
}
