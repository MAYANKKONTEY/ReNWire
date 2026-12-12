/**
 * Onboarding draft. In-memory only (never persisted) because it holds the
 * "why" note and custom labels in plaintext until they're encrypted on save.
 */
import { create } from 'zustand';

import { HABITS, type HabitKey, type Substance } from '@/domain/habits';
import { rankHabits, type PriorityInput, type PriorityResult } from '@/domain/priority';
import { assessSafety, type SafetyResult } from '@/domain/safety';

export interface HabitDraft {
  clientKey: string;
  key: HabitKey;
  customLabel: string;
  frequencyPerDay: string;
  years: string;
  harm: number | null;
  readiness: number | null;
  triggers: string[];
  dailyUse: boolean;
  substances: Substance[];
  costPerUnit: string;
  minutesPerUnit: string;
}

interface OnboardingState {
  order: string[];
  drafts: Record<string, HabitDraft>;
  whyNote: string;
  displayName: string;
  primaryOverride: string | null;
  medicalAck: boolean;
  customCounter: number;
  toggleHabit: (key: Exclude<HabitKey, 'custom'>) => void;
  addCustom: (label: string) => void;
  removeHabit: (clientKey: string) => void;
  updateDraft: (clientKey: string, patch: Partial<HabitDraft>) => void;
  set: (patch: Partial<Pick<OnboardingState, 'whyNote' | 'displayName' | 'primaryOverride' | 'medicalAck'>>) => void;
  reset: () => void;
}

const blank = (clientKey: string, key: HabitKey, customLabel = ''): HabitDraft => ({
  clientKey,
  key,
  customLabel,
  frequencyPerDay: '',
  years: '',
  harm: null,
  readiness: null,
  triggers: [],
  dailyUse: false,
  substances: [],
  costPerUnit: '',
  minutesPerUnit: '',
});

const empty = {
  order: [] as string[],
  drafts: {} as Record<string, HabitDraft>,
  whyNote: '',
  displayName: '',
  primaryOverride: null as string | null,
  medicalAck: false,
  customCounter: 0,
};

export const useOnboarding = create<OnboardingState>()((set, get) => ({
  ...empty,
  toggleHabit: (key) => {
    const { order, drafts } = get();
    if (drafts[key]) {
      get().removeHabit(key);
    } else {
      set({ order: [...order, key], drafts: { ...drafts, [key]: blank(key, key) } });
    }
  },
  addCustom: (label) => {
    const trimmed = label.trim().slice(0, 60);
    if (!trimmed) return;
    const n = get().customCounter + 1;
    const clientKey = `custom:${n}`;
    set({
      customCounter: n,
      order: [...get().order, clientKey],
      drafts: { ...get().drafts, [clientKey]: blank(clientKey, 'custom', trimmed) },
    });
  },
  removeHabit: (clientKey) => {
    const drafts = { ...get().drafts };
    delete drafts[clientKey];
    // Remove dangling links to the removed habit.
    for (const k of Object.keys(drafts)) {
      drafts[k] = { ...drafts[k], triggers: drafts[k].triggers.filter((t) => t !== clientKey) };
    }
    set({
      drafts,
      order: get().order.filter((k) => k !== clientKey),
      primaryOverride: get().primaryOverride === clientKey ? null : get().primaryOverride,
    });
  },
  updateDraft: (clientKey, patch) => set({ drafts: { ...get().drafts, [clientKey]: { ...get().drafts[clientKey], ...patch } } }),
  set: (patch) => set(patch),
  reset: () => set({ ...empty }),
}));

// ---------------------------------------------------------------------------
// Derivations
// ---------------------------------------------------------------------------
export function parseNum(s: string): number | null {
  const n = Number(s.replace(',', '.').trim());
  return s.trim() !== '' && Number.isFinite(n) ? n : null;
}

export function draftErrors(d: HabitDraft): string[] {
  const errs: string[] = [];
  const f = parseNum(d.frequencyPerDay);
  const y = parseNum(d.years);
  if (f === null || f < 0 || f > 200) errs.push('How often (0–200 a day)');
  // Years is optional: blank is saved as 0.
  if (d.years.trim() && (y === null || y < 0 || y > 80)) errs.push('How many years (0–80)');
  if (!d.harm) errs.push('How harmful it feels');
  if (!d.readiness) errs.push('How ready you are');
  if (d.key === 'custom' && !d.customLabel.trim()) errs.push('A name for this habit');
  if (d.key === 'drugs' && d.substances.length === 0) errs.push('Which substances');
  const cost = parseNum(d.costPerUnit);
  const minutes = parseNum(d.minutesPerUnit);
  if (d.costPerUnit.trim() && (cost === null || cost < 0)) errs.push('A valid cost');
  if (d.minutesPerUnit.trim() && (minutes === null || minutes < 0)) errs.push('Valid minutes');
  return errs;
}

export function safetyOf(d: HabitDraft): SafetyResult {
  return assessSafety({
    habitKey: d.key,
    frequencyPerDay: parseNum(d.frequencyPerDay) ?? 0,
    dailyUse: d.dailyUse,
    substances: d.substances,
  });
}

export function toPriorityInputs(order: string[], drafts: Record<string, HabitDraft>): PriorityInput[] {
  return order.map((k) => {
    const d = drafts[k];
    return {
      id: k,
      harm: d.harm ?? 1,
      readiness: d.readiness ?? 1,
      frequencyPerDay: parseNum(d.frequencyPerDay) ?? 0,
      triggers: d.triggers,
    };
  });
}

export function rankDrafts(order: string[], drafts: Record<string, HabitDraft>): PriorityResult[] {
  return rankHabits(toPriorityInputs(order, drafts));
}

export function draftLabel(d: HabitDraft) {
  return d.key === 'custom' ? d.customLabel || 'Custom habit' : HABITS[d.key].label;
}
