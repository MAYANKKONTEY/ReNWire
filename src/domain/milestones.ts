/**
 * Milestone badges. They only count things that can't be lost (total clean days,
 * urges ridden out, plans made), so a slip never takes a badge away.
 */

export type MilestoneIcon = 'sprout' | 'star' | 'trophy' | 'wave' | 'shield' | 'map' | 'compass';

export interface MilestoneInput {
  totalCleanDays: number;
  urgesResisted: number;
  sosSessions: number;
  plansMade: number;
}

export interface Milestone {
  key: string;
  title: string;
  hint: string;
  icon: MilestoneIcon;
  earned: boolean;
  /** 0..1 toward this badge */
  progress: number;
}

interface Def {
  key: string;
  title: string;
  hint: string;
  icon: MilestoneIcon;
  metric: keyof MilestoneInput;
  target: number;
}

export const MILESTONES: readonly Def[] = [
  { key: 'day-1', title: 'First clean day', hint: '1 clean day', icon: 'sprout', metric: 'totalCleanDays', target: 1 },
  { key: 'plan-1', title: 'Planner', hint: 'Make an if-then plan', icon: 'map', metric: 'plansMade', target: 1 },
  { key: 'sos-1', title: 'Wave rider', hint: 'Finish an SOS session', icon: 'wave', metric: 'sosSessions', target: 1 },
  { key: 'day-3', title: 'Three days', hint: '3 clean days', icon: 'sprout', metric: 'totalCleanDays', target: 3 },
  { key: 'urge-10', title: 'Steady hands', hint: 'Ride out 10 urges', icon: 'shield', metric: 'urgesResisted', target: 10 },
  { key: 'day-7', title: 'One week', hint: '7 clean days', icon: 'star', metric: 'totalCleanDays', target: 7 },
  { key: 'day-14', title: 'Two weeks', hint: '14 clean days', icon: 'star', metric: 'totalCleanDays', target: 14 },
  { key: 'urge-50', title: 'Urge surfer', hint: 'Ride out 50 urges', icon: 'compass', metric: 'urgesResisted', target: 50 },
  { key: 'day-30', title: 'Thirty days', hint: '30 clean days', icon: 'trophy', metric: 'totalCleanDays', target: 30 },
  { key: 'day-90', title: 'Ninety days', hint: '90 clean days', icon: 'trophy', metric: 'totalCleanDays', target: 90 },
];

const safe = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/**
 * `kept` = badge keys earned before. Counts can dip (a slip logged later the same
 * day, urges older than the 90-day window), so once earned a badge stays earned.
 */
export function computeMilestones(input: MilestoneInput, kept: readonly string[] = []): Milestone[] {
  return MILESTONES.map((d) => {
    const value = safe(input[d.metric]);
    const earned = value >= d.target || kept.includes(d.key);
    return {
      key: d.key,
      title: d.title,
      hint: d.hint,
      icon: d.icon,
      earned,
      progress: earned ? 1 : Math.min(1, value / d.target),
    };
  });
}

/** The closest badge not yet earned (largest progress, then list order), or null when all are earned. */
export function nextMilestone(list: readonly Milestone[]): Milestone | null {
  let best: Milestone | null = null;
  for (const m of list) if (!m.earned && (!best || m.progress > best.progress)) best = m;
  return best;
}
