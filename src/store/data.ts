import { Platform } from 'react-native';
import { create } from 'zustand';

import { addDays, deviceTimeZone, localDay, type Day } from '@/domain/dates';
import {
  createDataKey,
  currentKeyMatches,
  enc,
  forgetDataKey,
  hasKey,
  importRecoveryCode,
  keyCheckForCurrent,
  loadDataKey,
} from '@/lib/keyStore';
import {
  cancelPlanReminders,
  ensurePermission,
  getPushToken,
  notificationsSupported,
  resyncReminders,
  schedulePlanReminders,
} from '@/lib/notifications';
import { setCacheOwner, takeStaleFlag } from '@/lib/offlineCache';
import { enqueue, flushOutbox, readOutbox } from '@/lib/outbox';
import { uuid } from '@/lib/random';
import type { FrictionItem, Habit, Plan, Profile, Slip, UrgeLog } from '@/lib/types';
import { isNetworkError } from '@/lib/supabase';
import * as api from '@/services/api';
import { usePrefs } from './prefs';

export type ReminderStatus = 'off' | 'scheduled' | 'partial' | 'denied' | 'unsupported';

export type KeyState = 'ready' | 'needs_import';

interface DataState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  userId: string | null;
  profile: Profile | null;
  keyState: KeyState;
  habits: Habit[];
  plans: Plan[];
  friction: FrictionItem[];
  urges: UrgeLog[];
  slips: Slip[];
  /** Showing the last saved snapshot because the server can't be reached. */
  offline: boolean;

  load: (userId: string) => Promise<void>;
  /** Retry the server after reconnecting; keeps current data on failure. */
  refresh: () => Promise<void>;
  reloadData: () => Promise<void>;
  clear: () => void;

  updateProfile: (patch: api.ProfilePatch) => Promise<void>;
  setPrimary: (habitId: string, overridden: boolean) => Promise<void>;
  updateHabit: (habitId: string, patch: Parameters<typeof api.updateHabit>[1]) => Promise<void>;

  logUrge: (u: Omit<api.UrgeInsert, 'clientId' | 'noteEnc' | 'occurredAt'> & { note?: string | null; occurredAt?: string }) => Promise<string>;
  logSlip: (s: Omit<api.SlipInsert, 'clientId' | 'noteEnc'> & { note?: string | null }) => Promise<string>;

  /** Saves and (re)schedules reminders; `reminders` says what happened to them. */
  savePlan: (p: api.PlanInput) => Promise<{ plan: Plan; reminders: ReminderStatus }>;
  deletePlan: (id: string) => Promise<void>;
  markPlanUsed: (plan: Plan) => Promise<void>;

  toggleFriction: (item: FrictionItem) => Promise<void>;
  addFriction: (habitId: string, label: string) => Promise<void>;
  removeFriction: (id: string) => Promise<void>;

  importKey: (code: string) => Promise<void>;
  resetEncryption: () => Promise<void>;
}

const initial = {
  status: 'idle' as const,
  error: null,
  userId: null,
  profile: null,
  keyState: 'ready' as KeyState,
  habits: [],
  plans: [],
  friction: [],
  urges: [],
  slips: [],
  offline: false,
};

export const useData = create<DataState>()((set, get) => {
  const uid = () => {
    const id = get().userId;
    if (!id) throw new Error('Not signed in');
    return id;
  };
  const tz = () => get().profile?.timezone ?? deviceTimeZone();

  /** Merge items still waiting in the outbox so offline logs show up. */
  async function withPending(userId: string, urges: UrgeLog[], slips: Slip[]) {
    const pending = await readOutbox(userId);
    const urgeIds = new Set(urges.map((u) => u.id));
    const slipIds = new Set(slips.map((s) => s.id));
    const pu: UrgeLog[] = [];
    const ps: Slip[] = [];
    for (const item of pending) {
      const r = item.row as Record<string, never>;
      if (item.kind === 'urge' && !urgeIds.has(r.id)) {
        pu.push({
          id: r.id,
          habitId: r.habit_id,
          occurredAt: r.occurred_at,
          location: r.location,
          mood: r.mood,
          activity: r.activity,
          intensity: r.intensity,
          actedOn: r.acted_on,
          source: r.source,
          sosDurationSeconds: r.sos_duration_seconds,
          intensitySeries: r.intensity_series,
          note: null,
          pending: true,
        });
      }
      if (item.kind === 'slip' && !slipIds.has(r.id)) {
        ps.push({
          id: r.id,
          habitId: r.habit_id,
          occurredAt: r.occurred_at,
          localDay: localDay(r.occurred_at, tz()),
          urgeLogId: r.urge_log_id,
          location: r.location,
          mood: r.mood,
          activity: r.activity,
          note: null,
          planUpdated: r.plan_updated,
          pending: true,
        });
      }
    }
    return { urges: [...pu, ...urges], slips: [...ps, ...slips] };
  }

  return {
    ...initial,

    load: async (userId) => {
      set({ status: 'loading', error: null, userId, offline: false });
      setCacheOwner(userId);
      takeStaleFlag();
      try {
        // 1. Encryption key must be loaded before anything is decrypted.
        await loadDataKey(userId);
        let profile = await api.ensureProfile(userId, deviceTimeZone());

        // 2. Key reconciliation across devices.
        let keyState: KeyState = 'ready';
        if (!hasKey()) {
          if (profile.keyCheckEnc) {
            keyState = 'needs_import';
          } else {
            const check = await createDataKey(userId);
            const stored = await api.claimKeyCheck(userId, check);
            if (stored !== check) {
              // Another device created the account key first.
              await forgetDataKey(userId, { wipeDevice: true });
              keyState = 'needs_import';
            }
          }
        } else if (!profile.keyCheckEnc) {
          await api.claimKeyCheck(userId, keyCheckForCurrent()!).catch((e) => {
            if (!isNetworkError(e)) throw e; // offline: claim on the next online start
          });
        } else if (!currentKeyMatches(profile.keyCheckEnc)) {
          // Stale key on this device (e.g. encryption was reset elsewhere).
          await forgetDataKey(userId, { wipeDevice: true });
          keyState = 'needs_import';
        }
        profile = (await api.getProfile(userId)) ?? profile;

        // 3. Follow the user's timezone so "today" is right when travelling.
        const deviceTz = deviceTimeZone();
        if (profile.timezone !== deviceTz) {
          profile = await api.updateProfile(userId, { timezone: deviceTz }).catch(() => profile!);
        }

        usePrefs.getState().setDiscreet(profile.discreetMode);
        const profileStale = takeStaleFlag();
        set({ profile, keyState });
        if (profile.onboardingCompletedAt) await get().reloadData();
        set({ status: 'ready', offline: profileStale || get().offline });

        // 4. Background: deliver offline logs, register push token.
        flushOutbox(userId)
          .then(() => get().reloadData())
          .catch(() => {});
        if (Platform.OS !== 'web') {
          getPushToken()
            .then((t) => {
              if (t) return api.upsertPushToken(userId, t, Platform.OS as 'ios' | 'android');
            })
            .catch(() => {});
        }
      } catch (e) {
        set({ status: 'error', error: e instanceof Error ? e.message : 'Something went wrong' });
      }
    },

    refresh: async () => {
      const userId = get().userId;
      if (!userId || get().status !== 'ready') return;
      try {
        takeStaleFlag();
        const profile = await api.getProfile(userId);
        const profileStale = takeStaleFlag();
        if (profile) set({ profile });
        if (profile?.onboardingCompletedAt) await get().reloadData();
        set({ offline: profileStale || get().offline });
        if (!get().offline) await flushOutbox(userId).catch(() => {});
      } catch {
        // Still unreachable or failing: keep showing what we have.
      }
    },

    reloadData: async () => {
      const userId = uid();
      takeStaleFlag();
      const habits = await api.listHabits();
      const earliest = habits.reduce<Day>((min, h) => {
        const d = localDay(h.trackingStartedAt, tz());
        return d < min ? d : min;
      }, localDay(new Date(), tz()));
      const [plans, friction, urges, slips] = await Promise.all([
        api.listPlans(),
        api.listFriction(),
        api.listUrges(new Date(Date.now() - 90 * 86_400_000).toISOString()),
        api.listSlips(addDays(earliest, -1)),
      ]);
      const merged = await withPending(userId, urges, slips);
      set({ habits, plans, friction, ...merged, offline: takeStaleFlag() });
      resyncReminders(plans, get().profile?.discreetMode ?? false, usePrefs.getState().reminderLead).catch(() => {});
    },

    clear: () => {
      setCacheOwner(null);
      set({ ...initial });
    },

    updateProfile: async (patch) => {
      const profile = await api.updateProfile(uid(), patch);
      if (patch.discreetMode !== undefined) usePrefs.getState().setDiscreet(profile.discreetMode);
      set({ profile });
    },

    setPrimary: async (habitId, overridden) => {
      await api.setPrimaryHabit(habitId, overridden);
      set({ habits: await api.listHabits() });
    },

    updateHabit: async (habitId, patch) => {
      await api.updateHabit(habitId, patch);
      set({ habits: get().habits.map((h) => (h.id === habitId ? { ...h, ...patch } : h)) });
    },

    logUrge: async ({ note, occurredAt, ...u }) => {
      const userId = uid();
      const clientId = uuid();
      const input: api.UrgeInsert = {
        ...u,
        clientId,
        occurredAt: occurredAt ?? new Date().toISOString(),
        noteEnc: note?.trim() && hasKey() ? enc(note.trim()) : null,
      };
      const local: UrgeLog = {
        id: clientId,
        habitId: input.habitId,
        occurredAt: input.occurredAt,
        location: input.location as UrgeLog['location'],
        mood: input.mood as UrgeLog['mood'],
        activity: input.activity as UrgeLog['activity'],
        intensity: input.intensity,
        actedOn: input.actedOn,
        source: input.source,
        sosDurationSeconds: input.sosDurationSeconds ?? null,
        intensitySeries: input.intensitySeries ?? null,
        note: note?.trim() || null,
        pending: true,
      };
      set({ urges: [local, ...get().urges] });
      await enqueue(userId, { id: clientId, kind: 'urge', row: api.urgeRow(input, userId) });
      flushOutbox(userId)
        .then(async () => {
          const still = (await readOutbox(userId)).some((i) => i.id === clientId);
          if (!still) set({ urges: get().urges.map((x) => (x.id === clientId ? { ...x, pending: false } : x)) });
        })
        .catch(() => {});
      return clientId;
    },

    logSlip: async ({ note, ...s }) => {
      const userId = uid();
      const clientId = uuid();
      const input: api.SlipInsert = { ...s, clientId, noteEnc: note?.trim() && hasKey() ? enc(note.trim()) : null };
      set({ slips: [api.optimisticSlip(input, tz(), note?.trim() || null), ...get().slips] });
      await enqueue(userId, { id: clientId, kind: 'slip', row: api.slipRow(input, userId) });
      flushOutbox(userId).catch(() => {});
      return clientId;
    },

    savePlan: async (p) => {
      const plan = await api.savePlan(uid(), p);
      const exists = get().plans.some((x) => x.id === plan.id);
      set({ plans: exists ? get().plans.map((x) => (x.id === plan.id ? plan : x)) : [...get().plans, plan] });
      let reminders: ReminderStatus = 'off';
      if (!plan.notify || !plan.active) {
        await cancelPlanReminders(plan.id);
      } else if (!notificationsSupported) {
        reminders = 'unsupported';
      } else if (!(await ensurePermission())) {
        await cancelPlanReminders(plan.id);
        reminders = 'denied';
      } else {
        const n = await schedulePlanReminders(plan, get().profile?.discreetMode ?? false, usePrefs.getState().reminderLead);
        reminders = n >= plan.riskDays.length ? 'scheduled' : 'partial';
      }
      return { plan, reminders };
    },

    deletePlan: async (id) => {
      await api.deletePlan(id);
      await cancelPlanReminders(id);
      set({ plans: get().plans.filter((p) => p.id !== id) });
    },

    markPlanUsed: async (plan) => {
      set({ plans: get().plans.map((p) => (p.id === plan.id ? { ...p, timesUsed: p.timesUsed + 1 } : p)) });
      await api.bumpPlanUse(plan).catch(() => {});
    },

    toggleFriction: async (item) => {
      const done = !item.completedAt;
      const completedAt = done ? new Date().toISOString() : null;
      set({ friction: get().friction.map((f) => (f.id === item.id ? { ...f, completedAt } : f)) });
      try {
        await api.setFrictionDone(item.id, done);
      } catch (e) {
        set({ friction: get().friction.map((f) => (f.id === item.id ? item : f)) });
        throw e;
      }
    },

    addFriction: async (habitId, label) => {
      const item = await api.addCustomFriction(uid(), habitId, label, uuid().slice(0, 8));
      set({ friction: [...get().friction, item] });
    },

    removeFriction: async (id) => {
      await api.deleteFriction(id);
      set({ friction: get().friction.filter((f) => f.id !== id) });
    },

    importKey: async (code) => {
      const userId = uid();
      const check = get().profile?.keyCheckEnc;
      if (!check) throw new Error('No key found for this account.');
      await importRecoveryCode(userId, code, check);
      set({ keyState: 'ready' });
      await get().load(userId);
    },

    resetEncryption: async () => {
      const userId = uid();
      const check = await createDataKey(userId);
      await api.resetEncryptedData(userId, check);
      await get().load(userId);
    },
  };
});

// ---------------------------------------------------------------------------
// Selectors (pure helpers over state slices; call inside useMemo)
// ---------------------------------------------------------------------------
export function primaryHabit(habits: Habit[]): Habit | undefined {
  return habits.find((h) => h.mode === 'primary');
}

export function todayFor(profile: Profile | null): Day {
  return localDay(new Date(), profile?.timezone ?? deviceTimeZone());
}
