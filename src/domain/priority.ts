/**
 * Priority engine — pure, deterministic, no I/O.
 *
 *   score = harm·0.35 + frequency·0.25 + keystone·0.25 + readiness·0.15
 *
 * Every component is normalised to 0..1 first so the weights mean what they
 * say (raw harm is 1-5, raw frequency is unbounded, raw links are 0..n-1):
 *   harm       (h - 1) / 4
 *   readiness  (r - 1) / 4
 *   frequency  log(1 + f) / log(1 + 20), capped at 1. Log scale so that
 *              "20 cigarettes/day" does not drown out "1 porn session/day" —
 *              units differ across habits, the log compresses that.
 *   keystone   links / (n - 1): share of the user's OTHER habits this one triggers.
 *
 * Highest score → primary habit. Ties break on harm, then keystone links, then
 * frequency, then input order (stable).
 */

export const WEIGHTS = {
  harm: 0.35,
  frequency: 0.25,
  keystone: 0.25,
  readiness: 0.15,
} as const;

/** Frequency (per day) that maps to 1.0. Anything above is capped. */
export const FREQUENCY_CAP = 20;

export interface PriorityInput {
  id: string;
  /** 1-5, self-rated */
  harm: number;
  /** 1-5, self-rated */
  readiness: number;
  /** times per day, >= 0 (fractions allowed: 0.5 = every other day) */
  frequencyPerDay: number;
  /** ids of the user's OTHER habits that this habit tends to trigger */
  triggers: readonly string[];
}

export type Factor = keyof typeof WEIGHTS;

export interface PriorityResult {
  id: string;
  /** 0..1 */
  score: number;
  /** 1-based */
  rank: number;
  /** normalised 0..1 inputs */
  components: Record<Factor, number>;
  /** component × weight; sums to score */
  contributions: Record<Factor, number>;
  /** number of valid keystone links (deduped, self/unknown removed) */
  keystoneLinks: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function finiteOr(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}

export function normalizeScale(value: number): number {
  return (clamp(Math.round(finiteOr(value, 1)), 1, 5) - 1) / 4;
}

export function normalizeFrequency(perDay: number): number {
  const f = finiteOr(perDay, 0);
  if (f <= 0) return 0;
  return clamp(Math.log1p(f) / Math.log1p(FREQUENCY_CAP), 0, 1);
}

export function rankHabits(inputs: readonly PriorityInput[]): PriorityResult[] {
  const ids = new Set(inputs.map((i) => i.id));
  if (ids.size !== inputs.length) {
    throw new Error('rankHabits: duplicate habit ids');
  }
  const others = Math.max(0, inputs.length - 1);

  const scored = inputs.map((input, index) => {
    const validLinks = new Set(input.triggers.filter((t) => t !== input.id && ids.has(t)));
    const components: Record<Factor, number> = {
      harm: normalizeScale(input.harm),
      readiness: normalizeScale(input.readiness),
      frequency: normalizeFrequency(input.frequencyPerDay),
      keystone: others === 0 ? 0 : validLinks.size / others,
    };
    const contributions: Record<Factor, number> = {
      harm: components.harm * WEIGHTS.harm,
      frequency: components.frequency * WEIGHTS.frequency,
      keystone: components.keystone * WEIGHTS.keystone,
      readiness: components.readiness * WEIGHTS.readiness,
    };
    const score =
      contributions.harm + contributions.frequency + contributions.keystone + contributions.readiness;
    return {
      id: input.id,
      index,
      score: round4(score),
      components,
      contributions,
      keystoneLinks: validLinks.size,
    };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.components.harm - a.components.harm ||
      b.keystoneLinks - a.keystoneLinks ||
      b.components.frequency - a.components.frequency ||
      a.index - b.index,
  );

  return scored.map(({ index: _index, ...rest }, i) => ({ ...rest, rank: i + 1 }));
}

function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}

// ---------------------------------------------------------------------------
// Plain-English explanation
// ---------------------------------------------------------------------------

export interface ExplainContext {
  label: (id: string) => string;
  raw: (id: string) => { harm: number; readiness: number; frequencyPerDay: number };
}

const FACTOR_PHRASE: Record<Factor, (r: PriorityResult, raw: ReturnType<ExplainContext['raw']>) => string> = {
  harm: (_r, raw) => `you rated its harm ${raw.harm}/5`,
  frequency: (_r, raw) =>
    raw.frequencyPerDay >= 1
      ? `it happens about ${formatFreq(raw.frequencyPerDay)} a day`
      : `it happens about ${formatFreq(raw.frequencyPerDay * 7)} a week`,
  keystone: (r) =>
    `it tends to set off ${r.keystoneLinks} of your other habit${r.keystoneLinks === 1 ? '' : 's'}`,
  readiness: (_r, raw) => `you feel ${raw.readiness >= 4 ? 'ready' : 'fairly ready'} to work on it (${raw.readiness}/5)`,
};

function formatFreq(n: number) {
  const v = Math.round(n * 10) / 10;
  return `${v} time${v === 1 ? '' : 's'}`;
}

/** Top contributing factors, biggest first, ignoring ones that add (almost) nothing. */
export function topFactors(r: PriorityResult, max = 2): Factor[] {
  return (Object.keys(r.contributions) as Factor[])
    .filter((k) => r.contributions[k] >= 0.05)
    .sort((a, b) => r.contributions[b] - r.contributions[a])
    .slice(0, max);
}

export function explainRanking(results: readonly PriorityResult[], ctx: ExplainContext): string[] {
  if (results.length === 0) return [];
  const lines: string[] = [];
  const [first, second] = results;

  const reasons = topFactors(first, 3).map((k) => FACTOR_PHRASE[k](first, ctx.raw(first.id)));
  lines.push(
    reasons.length > 0
      ? `${ctx.label(first.id)} comes first because ${joinList(reasons)}.`
      : `${ctx.label(first.id)} comes first — your answers rate all your habits similarly, so start with the one you picked first.`,
  );
  if (first.keystoneLinks > 0) {
    lines.push(`Working on it first should make the others easier — that’s the “keystone” effect.`);
  }
  if (second) {
    const gap = Math.round((first.score - second.score) * 100);
    lines.push(
      gap <= 5
        ? `${ctx.label(second.id)} is a very close second. If it feels more urgent, it’s fine to switch.`
        : `${ctx.label(second.id)} is next. You’ll just log it for now — awareness alone often reduces it.`,
    );
  }
  if (results.length > 1) {
    lines.push(
      `One habit at a time works better than fighting everything at once. After 30 days at 80% or better, you can unlock the next one.`,
    );
  }
  return lines;
}

function joinList(items: string[]) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// ---------------------------------------------------------------------------
// Unlocking the next habit
// ---------------------------------------------------------------------------

export const UNLOCK_MIN_DAYS = 30;
export const UNLOCK_MIN_SCORE = 0.8;

export interface UnlockStatus {
  eligible: boolean;
  daysOnPrimary: number;
  daysRemaining: number;
  scoreMet: boolean;
}

/** days are whole local days, inclusive of the start day. */
export function unlockStatus(daysOnPrimary: number, recoveryScore: number): UnlockStatus {
  const days = Math.max(0, Math.floor(finiteOr(daysOnPrimary, 0)));
  const scoreMet = finiteOr(recoveryScore, 0) >= UNLOCK_MIN_SCORE;
  return {
    eligible: days >= UNLOCK_MIN_DAYS && scoreMet,
    daysOnPrimary: days,
    daysRemaining: Math.max(0, UNLOCK_MIN_DAYS - days),
    scoreMet,
  };
}
