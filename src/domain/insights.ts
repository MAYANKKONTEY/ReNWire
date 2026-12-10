/**
 * Trigger-mapping insights from urge logs — pure.
 */
import { localParts, type Day, diffDays } from './dates';
import type { ActivityKey, LocationKey, MoodKey } from './habits';

export const MAPPING_DAYS = 7;
export const MIN_LOGS_FOR_INSIGHTS = 3;

export interface UrgeLogLite {
  occurredAt: string; // ISO
  mood: MoodKey | null;
  location: LocationKey | null;
  activity: ActivityKey | null;
  intensity: number;
  actedOn: boolean;
}

export type TimeBucket = 'morning' | 'afternoon' | 'evening' | 'night';

export function timeBucket(hour: number): TimeBucket {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export const BUCKET_LABEL: Record<TimeBucket, string> = {
  morning: 'Mornings',
  afternoon: 'Afternoons',
  evening: 'Evenings',
  night: 'Late nights',
};

export interface BreakdownRow<K extends string> {
  key: K;
  count: number;
  actedRate: number; // 0..1
}

export interface Pattern {
  bucket: TimeBucket;
  location: LocationKey | null;
  mood: MoodKey | null;
  count: number;
  actedRate: number;
  avgIntensity: number;
  /** most common local hour inside this pattern */
  peakHour: number;
  /** weekdays (0=Sun) this pattern was seen on */
  weekdays: number[];
}

export interface Insights {
  total: number;
  resisted: number;
  /** [weekday 0..6][hour 0..23] counts */
  heatmap: number[][];
  heatmapMax: number;
  byMood: BreakdownRow<MoodKey>[];
  byLocation: BreakdownRow<LocationKey>[];
  byActivity: BreakdownRow<ActivityKey>[];
  topPatterns: Pattern[];
}

export function mappingProgress(trackingStartDay: Day, today: Day) {
  const daysElapsed = Math.max(0, diffDays(trackingStartDay, today));
  return {
    daysElapsed: Math.min(daysElapsed, MAPPING_DAYS),
    complete: daysElapsed >= MAPPING_DAYS,
  };
}

function breakdown<K extends string>(logs: readonly UrgeLogLite[], pick: (l: UrgeLogLite) => K | null): BreakdownRow<K>[] {
  const map = new Map<K, { count: number; acted: number }>();
  for (const l of logs) {
    const k = pick(l);
    if (!k) continue;
    const cur = map.get(k) ?? { count: 0, acted: 0 };
    cur.count++;
    if (l.actedOn) cur.acted++;
    map.set(k, cur);
  }
  return [...map.entries()]
    .map(([key, v]) => ({ key, count: v.count, actedRate: v.acted / v.count }))
    .sort((a, b) => b.count - a.count || b.actedRate - a.actedRate || a.key.localeCompare(b.key));
}

export function computeInsights(logs: readonly UrgeLogLite[], tz: string, maxPatterns = 3): Insights {
  const heatmap = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  let heatmapMax = 0;
  const groups = new Map<
    string,
    { bucket: TimeBucket; location: LocationKey | null; mood: MoodKey | null; n: number; acted: number; intensity: number; hours: number[]; weekdays: Set<number> }
  >();

  for (const l of logs) {
    const p = localParts(l.occurredAt, tz);
    heatmap[p.weekday][p.hour]++;
    heatmapMax = Math.max(heatmapMax, heatmap[p.weekday][p.hour]);

    const bucket = timeBucket(p.hour);
    const key = `${bucket}|${l.location ?? '-'}|${l.mood ?? '-'}`;
    const g = groups.get(key) ?? {
      bucket,
      location: l.location,
      mood: l.mood,
      n: 0,
      acted: 0,
      intensity: 0,
      hours: [],
      weekdays: new Set<number>(),
    };
    g.n++;
    if (l.actedOn) g.acted++;
    g.intensity += l.intensity;
    g.hours.push(p.hour);
    g.weekdays.add(p.weekday);
    groups.set(key, g);
  }

  const topPatterns: Pattern[] = [...groups.values()]
    .filter((g) => g.n >= 2 && (g.location !== null || g.mood !== null))
    .map((g) => ({
      bucket: g.bucket,
      location: g.location,
      mood: g.mood,
      count: g.n,
      actedRate: g.acted / g.n,
      avgIntensity: Math.round((g.intensity / g.n) * 10) / 10,
      peakHour: mode(g.hours),
      weekdays: [...g.weekdays].sort((a, b) => a - b),
    }))
    // Riskiest first: frequency, then how often it led to acting, then intensity.
    .sort((a, b) => b.count - a.count || b.actedRate - a.actedRate || b.avgIntensity - a.avgIntensity)
    .slice(0, maxPatterns);

  return {
    total: logs.length,
    resisted: logs.filter((l) => !l.actedOn).length,
    heatmap,
    heatmapMax,
    byMood: breakdown(logs, (l) => l.mood),
    byLocation: breakdown(logs, (l) => l.location),
    byActivity: breakdown(logs, (l) => l.activity),
    topPatterns,
  };
}

/** Most frequent value; ties → earliest value seen in sorted order. */
function mode(values: number[]): number {
  const counts = new Map<number, number>();
  let best = values[0] ?? 0;
  let bestCount = 0;
  for (const v of [...values].sort((a, b) => a - b)) {
    const c = (counts.get(v) ?? 0) + 1;
    counts.set(v, c);
    if (c > bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

/** "If it's evening, I'm at home and feeling bored" */
export function patternToTriggerText(
  p: Pick<Pattern, 'bucket' | 'location' | 'mood'>,
  labels: { location: (k: LocationKey) => string; mood: (k: MoodKey) => string },
): string {
  const parts: string[] = [`it’s ${BUCKET_LABEL[p.bucket].toLowerCase().replace(/s$/, '')}`];
  if (p.location) parts.push(`I’m at ${labels.location(p.location).toLowerCase()}`);
  if (p.mood) parts.push(`I feel ${labels.mood(p.mood).toLowerCase()}`);
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
