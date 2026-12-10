import { computeMilestones, MILESTONES, nextMilestone } from '../milestones';

const zero = { totalCleanDays: 0, urgesResisted: 0, sosSessions: 0, plansMade: 0 };

describe('computeMilestones', () => {
  it('starts with nothing earned and zero progress', () => {
    const list = computeMilestones(zero);
    expect(list).toHaveLength(MILESTONES.length);
    expect(list.every((m) => !m.earned && m.progress === 0)).toBe(true);
  });

  it('earns badges at their thresholds and reports partial progress', () => {
    const list = computeMilestones({ totalCleanDays: 7, urgesResisted: 5, sosSessions: 1, plansMade: 2 });
    const by = Object.fromEntries(list.map((m) => [m.key, m]));
    expect(by['day-1'].earned && by['day-3'].earned && by['day-7'].earned).toBe(true);
    expect(by['day-14'].earned).toBe(false);
    expect(by['day-14'].progress).toBeCloseTo(0.5);
    expect(by['urge-10'].progress).toBeCloseTo(0.5);
    expect(by['sos-1'].earned && by['plan-1'].earned).toBe(true);
  });

  it('ignores negative, fractional and non-finite input', () => {
    const list = computeMilestones({ totalCleanDays: -4, urgesResisted: Number.NaN, sosSessions: 0.9, plansMade: Infinity });
    expect(list.every((m) => m.progress >= 0 && m.progress <= 1)).toBe(true);
    expect(list.find((m) => m.key === 'sos-1')!.earned).toBe(false);
    expect(list.find((m) => m.key === 'plan-1')!.earned).toBe(false);
  });
});

describe('nextMilestone', () => {
  it('picks the closest unearned badge, earliest on ties', () => {
    expect(nextMilestone(computeMilestones(zero))!.key).toBe('day-1');
    const list = computeMilestones({ totalCleanDays: 12, urgesResisted: 2, sosSessions: 1, plansMade: 1 });
    expect(nextMilestone(list)!.key).toBe('day-14');
  });

  it('returns null when everything is earned', () => {
    expect(nextMilestone(computeMilestones({ totalCleanDays: 999, urgesResisted: 999, sosSessions: 9, plansMade: 9 }))).toBeNull();
  });

  it('keeps a badge once earned even if a count dips', () => {
    const zero = { totalCleanDays: 6, urgesResisted: 0, sosSessions: 0, plansMade: 0 };
    const list = computeMilestones(zero, ['day-7', 'unknown-key']);
    const week = list.find((m) => m.key === 'day-7')!;
    expect(week.earned).toBe(true);
    expect(week.progress).toBe(1);
    expect(list.find((m) => m.key === 'day-14')!.earned).toBe(false);
    expect(list).toHaveLength(MILESTONES.length);
  });
});
