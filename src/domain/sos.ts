/**
 * Urge-surfing session timing — pure, derived from timestamps (not intervals)
 * so it stays correct if the app is backgrounded or the JS thread stalls.
 */

export const SOS_DURATION_SEC = 10 * 60;
export const CHECK_EVERY_SEC = 2 * 60;
/** Session lengths offered in Preferences (minutes). */
export const SOS_MINUTE_OPTIONS = [5, 10, 15] as const;

export type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'rest';

/** Seconds per phase. `rest` is the pause after breathing out (box breathing). */
export interface BreathPattern {
  inhale: number;
  hold: number;
  exhale: number;
  rest: number;
}

export type BreathPatternKey = 'calm' | 'box' | 'relax';

export const BREATH_PATTERNS: Record<BreathPatternKey, BreathPattern & { label: string; hint: string }> = {
  calm: { inhale: 4, hold: 2, exhale: 6, rest: 0, label: 'Calm 4-2-6', hint: 'Long breath out. The default.' },
  box: { inhale: 4, hold: 4, exhale: 4, rest: 4, label: 'Box 4-4-4-4', hint: 'Even and steady.' },
  relax: { inhale: 4, hold: 7, exhale: 8, rest: 0, label: 'Relax 4-7-8', hint: 'Slowest. Good when wound up.' },
};

/** Default: 4s in, 2s hold, 6s out — long exhale for parasympathetic shift. */
export const BREATH: BreathPattern = BREATH_PATTERNS.calm;

export function breathCycle(p: BreathPattern = BREATH): number {
  return p.inhale + p.hold + p.exhale + p.rest;
}

export function elapsedSeconds(startedAtMs: number, nowMs: number, durationSec = SOS_DURATION_SEC): number {
  return Math.min(durationSec, Math.max(0, Math.floor((nowMs - startedAtMs) / 1000)));
}

export function remainingSeconds(startedAtMs: number, nowMs: number, durationSec = SOS_DURATION_SEC): number {
  return durationSec - elapsedSeconds(startedAtMs, nowMs, durationSec);
}

export function breathPhase(elapsedSec: number, p: BreathPattern = BREATH): { phase: BreathPhase; secondsLeft: number } {
  const cycle = breathCycle(p);
  const t = ((elapsedSec % cycle) + cycle) % cycle;
  let edge = p.inhale;
  if (t < edge) return { phase: 'inhale', secondsLeft: edge - t };
  edge += p.hold;
  if (t < edge) return { phase: 'hold', secondsLeft: edge - t };
  edge += p.exhale;
  if (t < edge) return { phase: 'exhale', secondsLeft: edge - t };
  return { phase: 'rest', secondsLeft: cycle - t };
}

/** Seconds a phase lasts in a pattern (for animation timing). */
export function phaseSeconds(phase: BreathPhase, p: BreathPattern = BREATH): number {
  return p[phase];
}

/** Index (1-based) of the intensity check that is due, or 0 if none is due. */
export function dueCheckIndex(elapsedSec: number, checksDone: number): number {
  const due = Math.floor(elapsedSec / CHECK_EVERY_SEC);
  return due > checksDone ? checksDone + 1 : 0;
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Simple read of the series to give honest, encouraging feedback. */
export function urgeTrend(series: readonly number[]): 'falling' | 'steady' | 'rising' | 'unknown' {
  if (series.length < 2) return 'unknown';
  const delta = series[series.length - 1] - series[0];
  if (delta <= -2) return 'falling';
  if (delta >= 2) return 'rising';
  return 'steady';
}
