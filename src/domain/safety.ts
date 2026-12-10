/**
 * Medical-safety screen. Stopping some substances abruptly after regular use
 * can be dangerous (e.g. seizures with alcohol, benzodiazepine, barbiturate or
 * GHB withdrawal; high overdose risk on relapse after opioid tolerance drops).
 * For those, ReNWire blocks cold-turkey mode and offers "taper with doctor".
 *
 * This is product logic, not medical advice. It errs on the side of caution:
 * "daily" is true if the user says so OR their average is >= 1 use/day.
 */
import type { HabitKey, Substance } from './habits';

export const SUPERVISED_SUBSTANCES: readonly Substance[] = ['benzodiazepines', 'opioids', 'barbiturates', 'ghb'];

export interface SafetyInput {
  habitKey: HabitKey;
  frequencyPerDay: number;
  dailyUse: boolean;
  substances: readonly Substance[];
}

export type SafetyLevel = 'block' | 'warn' | 'ok';

export interface SafetyResult {
  level: SafetyLevel;
  /** short machine reasons, for analytics-free logic and tests */
  reasons: string[];
}

export function isDaily(input: Pick<SafetyInput, 'dailyUse' | 'frequencyPerDay'>): boolean {
  return input.dailyUse || (Number.isFinite(input.frequencyPerDay) && input.frequencyPerDay >= 1);
}

export function assessSafety(input: SafetyInput): SafetyResult {
  const daily = isDaily(input);
  const reasons: string[] = [];

  if (input.habitKey === 'alcohol') {
    if (daily) reasons.push('alcohol_daily');
    return { level: daily ? 'block' : 'ok', reasons };
  }

  if (input.habitKey === 'drugs') {
    const supervised = input.substances.filter((s) => SUPERVISED_SUBSTANCES.includes(s));
    if (supervised.length > 0) {
      supervised.forEach((s) => reasons.push(daily ? `${s}_daily` : `${s}_regular`));
      return { level: daily ? 'block' : 'warn', reasons };
    }
    // Unknown / unspecified substances used daily: warn, don't block.
    if (daily && (input.substances.length === 0 || input.substances.includes('other'))) {
      reasons.push('unknown_substance_daily');
      return { level: 'warn', reasons };
    }
    if (daily && input.substances.includes('stimulants')) {
      reasons.push('stimulants_daily');
      return { level: 'warn', reasons };
    }
  }

  return { level: 'ok', reasons };
}

/** Mirrors the user_habits_medical_taper CHECK constraint in SQL. */
export function requiresTaper(input: SafetyInput): boolean {
  return assessSafety(input).level === 'block';
}

export const SAFETY_COPY = {
  title: 'Please talk to a doctor first',
  body:
    'Stopping suddenly after daily use of alcohol, benzodiazepines, barbiturates, GHB or opioids can be dangerous. ' +
    'Withdrawal can cause seizures and other serious symptoms, and tolerance drops fast — which raises overdose risk if you use again.',
  plan:
    'ReNWire will set this habit to “Taper with doctor”: instead of counting slips, you’ll track whether you stayed within the plan you agree with a medical professional.',
  emergency:
    'If you have shaking, hallucinations, confusion, a seizure, or chest pain — get emergency medical help now.',
  warn:
    'Some substances are safer to reduce with medical support. Consider speaking to a doctor or local support service before you stop.',
} as const;
