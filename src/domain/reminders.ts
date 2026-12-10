/**
 * High-risk window → weekly local notification slots, LEAD_MINUTES earlier.
 * Pure: the notification module turns slots into expo-notifications triggers.
 */

export const LEAD_MINUTES = 10;

export interface ReminderSlot {
  /** expo-notifications weekday: 1 = Sunday … 7 = Saturday */
  weekday: number;
  hour: number;
  minute: number;
}

/** Parses 'HH:MM' or 'HH:MM:SS' (Postgres `time`). */
export function parseTime(t: string): { hour: number; minute: number } {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(t.trim());
  if (!m) throw new Error(`Invalid time: ${t}`);
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) throw new Error(`Invalid time: ${t}`);
  return { hour, minute };
}

export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * @param windowStart 'HH:MM' local start of the high-risk window
 * @param days        weekdays 0 (Sun) … 6 (Sat)
 */
export function reminderSlots(windowStart: string, days: readonly number[], lead = LEAD_MINUTES): ReminderSlot[] {
  const { hour, minute } = parseTime(windowStart);
  const startMin = hour * 60 + minute - lead;
  const dayShift = startMin < 0 ? -1 : 0;
  const m = ((startMin % 1440) + 1440) % 1440;

  const seen = new Set<number>();
  const slots: ReminderSlot[] = [];
  for (const d of days) {
    if (!Number.isInteger(d) || d < 0 || d > 6) continue;
    const wd = (((d + dayShift) % 7) + 7) % 7;
    if (seen.has(wd)) continue;
    seen.add(wd);
    slots.push({ weekday: wd + 1, hour: Math.floor(m / 60), minute: m % 60 });
  }
  return slots.sort((a, b) => a.weekday - b.weekday);
}

/** Neutral copy: never mentions a habit, urge or app purpose. */
export const NEUTRAL_REMINDERS = [
  'A good moment for a 2-minute reset.',
  'Quick check-in: how are you doing?',
  'Time for your plan. You’ve got this.',
  'Take a breath. Your next step is ready.',
] as const;

export function neutralReminderBody(seed: number): string {
  return NEUTRAL_REMINDERS[Math.abs(Math.trunc(seed)) % NEUTRAL_REMINDERS.length];
}
