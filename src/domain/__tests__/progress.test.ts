import { addDays, diffDays, localDay, localParts } from '../dates';
import { computeProgress, computeSavings, formatMinutes, WINDOW_DAYS } from '../progress';

describe('dates', () => {
  it('adds/diffs across DST and month/year ends', () => {
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(diffDays('2026-01-01', '2026-12-31')).toBe(364);
  });
  it('computes local day/hour in a timezone', () => {
    // 2026-12-09T20:00Z is 2026-12-10 01:30 in Kolkata, Wednesday 12:00 in LA
    expect(localDay('2026-12-09T20:00:00Z', 'Asia/Kolkata')).toBe('2026-12-10');
    expect(localParts('2026-12-09T20:00:00Z', 'Asia/Kolkata')).toMatchObject({ hour: 1, minute: 30, weekday: 4 });
    expect(localParts('2026-12-09T20:00:00Z', 'America/Los_Angeles')).toMatchObject({ day: '2026-12-09', hour: 12, weekday: 3 });
  });
  it('rejects malformed days', () => {
    expect(() => addDays('2026-13-45', 1)).toThrow();
  });
});

describe('computeProgress', () => {
  const today = '2026-12-10';

  it('scores 100% with no slips and never resets to zero on a slip', () => {
    const clean = computeProgress({ trackingStartDay: addDays(today, -59), today, slipDays: [] });
    expect(clean.recoveryScore).toBe(1);
    expect(clean.daysInWindow).toBe(WINDOW_DAYS);

    const oneSlipToday = computeProgress({ trackingStartDay: addDays(today, -59), today, slipDays: [today] });
    expect(oneSlipToday.recoveryScore).toBeCloseTo(29 / 30, 4);
    expect(oneSlipToday.currentStreak).toBe(0);
    expect(oneSlipToday.longestStreak).toBe(59);
    expect(oneSlipToday.totalCleanDays).toBe(59);
  });

  it('clips the window to the tracking start (no penalty for being new)', () => {
    const p = computeProgress({ trackingStartDay: addDays(today, -4), today, slipDays: [addDays(today, -2)] });
    expect(p.daysInWindow).toBe(5);
    expect(p.recoveryScore).toBe(0.8);
    expect(p.currentStreak).toBe(2);
    expect(p.longestStreak).toBe(2);
  });

  it('counts multiple slips on one day once, ignores slips outside range', () => {
    const p = computeProgress({
      trackingStartDay: addDays(today, -9),
      today,
      slipDays: [addDays(today, -3), addDays(today, -3), addDays(today, -40), addDays(today, 2)],
    });
    expect(p.cleanDaysInWindow).toBe(9);
    expect(p.recoveryScore).toBe(0.9);
  });

  it('excludes slips older than 30 days from the score but keeps streak history', () => {
    const p = computeProgress({ trackingStartDay: addDays(today, -100), today, slipDays: [addDays(today, -31)] });
    expect(p.recoveryScore).toBe(1);
    expect(p.currentStreak).toBe(31);
    expect(p.longestStreak).toBe(69);
  });

  it('matches the SQL fixture: 10 tracked days, 2 slip days → 0.8', () => {
    const p = computeProgress({ trackingStartDay: addDays(today, -9), today, slipDays: [addDays(today, -1), addDays(today, -3)] });
    expect(p.recoveryScore).toBe(0.8);
  });

  it('first day ever counts as one tracked day', () => {
    const p = computeProgress({ trackingStartDay: today, today, slipDays: [] });
    expect(p.totalDaysTracked).toBe(1);
    expect(p.recoveryScore).toBe(1);
  });

  it('handles a start day in the future (timezone change) without NaN', () => {
    const p = computeProgress({ trackingStartDay: addDays(today, 1), today, slipDays: [] });
    expect(p.recoveryScore).toBe(1);
    expect(p.totalDaysTracked).toBe(0);
  });

  it('builds a 30-cell calendar, oldest first', () => {
    const p = computeProgress({ trackingStartDay: addDays(today, -2), today, slipDays: [addDays(today, -1)] });
    expect(p.calendar).toHaveLength(30);
    expect(p.calendar[29]).toEqual({ day: today, status: 'clean' });
    expect(p.calendar[28].status).toBe('slip');
    expect(p.calendar[0].status).toBe('untracked');
  });
});

describe('savings', () => {
  it('computes money from clean days at baseline', () => {
    expect(computeSavings({ kind: 'money', baselinePerDay: 10, perUnit: 0.5, cleanDays: 20 })).toEqual({ kind: 'money', amount: 100 });
  });
  it('computes time in minutes', () => {
    expect(computeSavings({ kind: 'time', baselinePerDay: 4, perUnit: 15, cleanDays: 3 })).toEqual({ kind: 'time', amount: 180 });
  });
  it('returns null when not configured', () => {
    expect(computeSavings({ kind: null, baselinePerDay: 1, perUnit: 1, cleanDays: 1 })).toBeNull();
    expect(computeSavings({ kind: 'money', baselinePerDay: 1, perUnit: null, cleanDays: 1 })).toBeNull();
    expect(computeSavings({ kind: 'money', baselinePerDay: 0, perUnit: 2, cleanDays: 1 })).toBeNull();
  });
  it('formats minutes', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(90)).toBe('1.5 h');
    expect(formatMinutes(60 * 72)).toBe('3 days');
  });
});
