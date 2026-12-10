import type { Day } from '@/domain/dates';
import type { ActivityKey, HabitKey, LocationKey, MoodKey, Substance } from '@/domain/habits';

export type HabitMode = 'primary' | 'awareness' | 'maintenance' | 'paused';
export type QuitMode = 'cold_turkey' | 'taper_with_doctor';

/** All *_enc fields arrive here already decrypted (or as LOCKED_TEXT). */
export interface Profile {
  id: string;
  displayName: string | null;
  timezone: string;
  whyNote: string | null;
  discreetMode: boolean;
  currency: string;
  medicalAckAt: string | null;
  onboardingCompletedAt: string | null;
  keyCheckEnc: string | null;
}

export interface Habit {
  id: string;
  key: HabitKey;
  customLabel: string | null;
  substances: Substance[];
  frequencyPerDay: number;
  dailyUse: boolean;
  years: number;
  harm: number;
  readiness: number;
  mode: HabitMode;
  quitMode: QuitMode;
  priorityScore: number | null;
  priorityRank: number | null;
  priorityOverridden: boolean;
  trackingStartedAt: string;
  primaryStartedAt: string | null;
  costPerUnit: number | null;
  minutesPerUnit: number | null;
  /** ids of other habits this one triggers */
  triggers: string[];
}

export interface UrgeLog {
  id: string;
  habitId: string;
  occurredAt: string;
  location: LocationKey | null;
  mood: MoodKey | null;
  activity: ActivityKey | null;
  intensity: number;
  actedOn: boolean;
  source: 'manual' | 'sos';
  sosDurationSeconds: number | null;
  intensitySeries: number[] | null;
  note: string | null;
  /** true while it only exists in the offline outbox */
  pending?: boolean;
}

export interface Slip {
  id: string;
  habitId: string;
  occurredAt: string;
  localDay: Day;
  urgeLogId: string | null;
  location: LocationKey | null;
  mood: MoodKey | null;
  activity: ActivityKey | null;
  note: string | null;
  planUpdated: boolean;
  pending?: boolean;
}

export type TriggerKind = 'time' | 'location' | 'mood' | 'activity' | 'custom';

export interface Plan {
  id: string;
  habitId: string;
  triggerKind: TriggerKind;
  triggerText: string;
  actionText: string;
  replacementKey: string | null;
  /** 'HH:MM' */
  riskWindowStart: string | null;
  /** 0 = Sunday */
  riskDays: number[];
  notify: boolean;
  active: boolean;
  timesUsed: number;
}

export interface FrictionItem {
  id: string;
  habitId: string;
  itemKey: string;
  customLabel: string | null;
  completedAt: string | null;
}

export interface MyPartner {
  partnershipId: string;
  status: 'pending' | 'active' | 'revoked';
  partnerName: string | null;
  shareHabitDetails: boolean;
  allowSos: boolean;
  createdAt: string;
  acceptedAt: string | null;
  inviteExpiresAt: string | null;
}

export interface SupportedPerson {
  partnershipId: string;
  displayName: string;
  recoveryScore: number | null;
  daysTracked: number | null;
  habitKey: HabitKey | null;
  lastSosAt: string | null;
  openSosCount: number;
}
