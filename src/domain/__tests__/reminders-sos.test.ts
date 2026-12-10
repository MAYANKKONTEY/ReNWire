import { neutralReminderBody, NEUTRAL_REMINDERS, parseTime, reminderSlots } from '../reminders';
import { BREATH_PATTERNS, breathCycle, breathPhase, dueCheckIndex, phaseSeconds, elapsedSeconds, formatClock, remainingSeconds, SOS_DURATION_SEC, urgeTrend } from '../sos';

describe('reminderSlots', () => {
  it('schedules 10 minutes before the window, Expo weekday numbering', () => {
    expect(reminderSlots('22:00', [1, 3])).toEqual([
      { weekday: 2, hour: 21, minute: 50 },
      { weekday: 4, hour: 21, minute: 50 },
    ]);
  });
  it('wraps to the previous day (and Saturday→Sunday wrap)', () => {
    expect(reminderSlots('00:05', [0])).toEqual([{ weekday: 7, hour: 23, minute: 55 }]);
    expect(reminderSlots('00:05', [1])).toEqual([{ weekday: 1, hour: 23, minute: 55 }]);
  });
  it('accepts Postgres time format, dedupes, drops invalid days', () => {
    expect(reminderSlots('07:30:00', [2, 2, 9, -1, 1.5])).toEqual([{ weekday: 3, hour: 7, minute: 20 }]);
  });
  it('rejects bad times', () => {
    expect(() => parseTime('25:00')).toThrow();
    expect(() => parseTime('nope')).toThrow();
  });
  it('neutral copy never mentions habits', () => {
    for (const t of NEUTRAL_REMINDERS) expect(t).not.toMatch(/porn|smok|drink|alcohol|drug|urge|relapse|slip|quit/i);
    expect(NEUTRAL_REMINDERS).toContain(neutralReminderBody(-7));
  });
});

describe('sos timing', () => {
  const t0 = 1_000_000;
  it('derives elapsed/remaining from timestamps and clamps', () => {
    expect(elapsedSeconds(t0, t0 + 61_900)).toBe(61);
    expect(remainingSeconds(t0, t0 + 61_000)).toBe(SOS_DURATION_SEC - 61);
    expect(elapsedSeconds(t0, t0 - 5000)).toBe(0);
    expect(elapsedSeconds(t0, t0 + 3_600_000)).toBe(SOS_DURATION_SEC);
  });
  it('cycles 4-2-6 breathing', () => {
    expect(breathPhase(0)).toEqual({ phase: 'inhale', secondsLeft: 4 });
    expect(breathPhase(4)).toEqual({ phase: 'hold', secondsLeft: 2 });
    expect(breathPhase(6)).toEqual({ phase: 'exhale', secondsLeft: 6 });
    expect(breathPhase(12)).toEqual({ phase: 'inhale', secondsLeft: 4 });
  });

  it('supports other breathing patterns, including a rest after exhaling', () => {
    const box = BREATH_PATTERNS.box;
    expect(breathCycle(box)).toBe(16);
    expect(breathPhase(0, box)).toEqual({ phase: 'inhale', secondsLeft: 4 });
    expect(breathPhase(8, box)).toEqual({ phase: 'exhale', secondsLeft: 4 });
    expect(breathPhase(12, box)).toEqual({ phase: 'rest', secondsLeft: 4 });
    expect(breathPhase(16, box)).toEqual({ phase: 'inhale', secondsLeft: 4 });
    const relax = BREATH_PATTERNS.relax;
    expect(breathPhase(4, relax)).toEqual({ phase: 'hold', secondsLeft: 7 });
    expect(breathPhase(11, relax)).toEqual({ phase: 'exhale', secondsLeft: 8 });
    expect(breathPhase(19, relax)).toEqual({ phase: 'inhale', secondsLeft: 4 });
    expect(phaseSeconds('rest', BREATH_PATTERNS.calm)).toBe(0);
  });

  it('honours a custom session length', () => {
    const t0 = 1_000_000;
    expect(elapsedSeconds(t0, t0 + 3_600_000, 300)).toBe(300);
    expect(remainingSeconds(t0, t0 + 60_000, 300)).toBe(240);
  });
  it('asks for an intensity check every 2 minutes, one at a time', () => {
    expect(dueCheckIndex(119, 0)).toBe(0);
    expect(dueCheckIndex(120, 0)).toBe(1);
    expect(dueCheckIndex(130, 1)).toBe(0);
    expect(dueCheckIndex(600, 1)).toBe(2); // backgrounded: catch up one at a time
    expect(dueCheckIndex(600, 5)).toBe(0);
  });
  it('formats clock and trend', () => {
    expect(formatClock(599)).toBe('9:59');
    expect(urgeTrend([8, 7, 5])).toBe('falling');
    expect(urgeTrend([5, 5])).toBe('steady');
    expect(urgeTrend([3, 6])).toBe('rising');
    expect(urgeTrend([3])).toBe('unknown');
  });
});
