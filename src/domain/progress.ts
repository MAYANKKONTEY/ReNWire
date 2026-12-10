/**
 * Progress maths — pure. Mirrors public.recovery_score() in SQL.
 *
 * Recovery score = clean days / days in window, where the window is the last
 * 30 local days clipped to when tracking started. A slip marks ONE day as not
 * clean; it never wipes out the other days. That is the whole point.
 */
import { addDays, diffDays, type Day } from './dates';

export const WINDOW_DAYS = 30;

export interface ProgressInput {
  trackingStartDay: Day;
  today: Day;
  /** local days that had at least one slip (duplicates allowed) */
  slipDays: readonly Day[];
}

export type DayStatus = 'clean' | 'slip' | 'untracked';

export interface DayCell {
  day: Day;
  status: DayStatus;
}

export interface Progress {
  /** 0..1 */
  recoveryScore: number;
  daysInWindow: number;
  cleanDaysInWindow: number;
  totalDaysTracked: number;
  totalCleanDays: number;
  currentStreak: number;
  longestStreak: number;
  /** last 30 days, oldest first */
  calendar: DayCell[];
}

export function computeProgress({ trackingStartDay, today, slipDays }: ProgressInput): Progress {
  const slips = new Set(slipDays);
  const totalDaysTracked = Math.max(0, diffDays(trackingStartDay, today) + 1);

  if (totalDaysTracked === 0) {
    // Tracking starts in the future (clock skew / timezone change). Treat as fresh start.
    return {
      recoveryScore: 1,
      daysInWindow: 0,
      cleanDaysInWindow: 0,
      totalDaysTracked: 0,
      totalCleanDays: 0,
      currentStreak: 0,
      longestStreak: 0,
      calendar: buildCalendar(today, trackingStartDay, slips),
    };
  }

  const windowStart = maxDay(addDays(today, -(WINDOW_DAYS - 1)), trackingStartDay);
  const daysInWindow = diffDays(windowStart, today) + 1;
  let slipDaysInWindow = 0;
  let totalSlipDays = 0;
  for (const d of slips) {
    if (d >= trackingStartDay && d <= today) {
      totalSlipDays++;
      if (d >= windowStart) slipDaysInWindow++;
    }
  }
  const cleanDaysInWindow = daysInWindow - slipDaysInWindow;

  // Streaks: walk from start to today once.
  let run = 0;
  let longest = 0;
  for (let i = 0; i < totalDaysTracked; i++) {
    const d = addDays(trackingStartDay, i);
    if (slips.has(d)) {
      run = 0;
    } else {
      run++;
      if (run > longest) longest = run;
    }
  }

  return {
    recoveryScore: round4(cleanDaysInWindow / daysInWindow),
    daysInWindow,
    cleanDaysInWindow,
    totalDaysTracked,
    totalCleanDays: totalDaysTracked - totalSlipDays,
    currentStreak: run,
    longestStreak: longest,
    calendar: buildCalendar(today, trackingStartDay, slips),
  };
}

function buildCalendar(today: Day, start: Day, slips: Set<Day>): DayCell[] {
  const cells: DayCell[] = [];
  for (let i = WINDOW_DAYS - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    cells.push({ day, status: day < start ? 'untracked' : slips.has(day) ? 'slip' : 'clean' });
  }
  return cells;
}

function maxDay(a: Day, b: Day): Day {
  return a > b ? a : b;
}

function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}

// ---------------------------------------------------------------------------
// Savings
// ---------------------------------------------------------------------------

export interface SavingsInput {
  kind: 'money' | 'time' | null;
  baselinePerDay: number;
  /** money per unit, or minutes per unit */
  perUnit: number | null | undefined;
  cleanDays: number;
}

export interface Savings {
  kind: 'money' | 'time';
  /** money in currency units, or minutes */
  amount: number;
}

/**
 * Conservative estimate: only clean days count, at the user's own baseline.
 * Slip days count as zero saved (we don't know how much was used).
 */
export function computeSavings({ kind, baselinePerDay, perUnit, cleanDays }: SavingsInput): Savings | null {
  if (!kind || perUnit == null || !Number.isFinite(perUnit) || perUnit <= 0) return null;
  if (!Number.isFinite(baselinePerDay) || baselinePerDay <= 0) return null;
  const amount = Math.max(0, cleanDays) * baselinePerDay * perUnit;
  return { kind, amount: kind === 'money' ? Math.round(amount * 100) / 100 : Math.round(amount) };
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${Math.round(min)} min`;
  const h = min / 60;
  if (h < 48) return `${Math.round(h * 10) / 10} h`;
  return `${Math.round(h / 24)} days`;
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount)}`;
  }
}
