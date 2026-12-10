import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { BreathPatternKey } from '@/domain/sos';

export const REMINDER_LEAD_OPTIONS = [5, 10, 15, 30] as const;

/** Device-local preferences. Needed before data loads (e.g. on the lock screen), never synced. */
interface PrefsState {
  /** Mirrors profile.discreet_mode so the lock screen can use it before login data loads. */
  discreet: boolean;
  /** Show Wren, the cartoon buddy, and illustrated badges. */
  showMascot: boolean;
  haptics: boolean;
  sosMinutes: number;
  breathPattern: BreathPatternKey;
  /** Minutes before a risky window that reminders fire. */
  reminderLead: number;
  /** User closed the "install the app" banner (web). */
  installHintDismissed: boolean;
  /** habitId → badge keys already earned (so a dipping count never takes one back). */
  earnedBadges: Record<string, string[]>;
  /** Most Glow Grid rounds cleared in one game. */
  gameBest: number;
  keepBadges: (habitId: string, keys: string[]) => void;
  setDiscreet: (v: boolean) => void;
  set: (patch: Partial<Omit<PrefsState, 'set' | 'setDiscreet' | 'reset' | 'keepBadges'>>) => void;
  reset: () => void;
}

const DEFAULTS = {
  discreet: false,
  showMascot: true,
  haptics: true,
  sosMinutes: 10,
  breathPattern: 'calm' as BreathPatternKey,
  reminderLead: 10,
  installHintDismissed: false,
  earnedBadges: {} as Record<string, string[]>,
  gameBest: 0,
};

export const usePrefs = create<PrefsState>()(
  persist(
    (set, get) => ({
      ...DEFAULTS,
      setDiscreet: (discreet) => set({ discreet }),
      set: (patch) => set(patch),
      // Look & feel only: discreet mode, the install hint, badges and the game record survive a reset.
      reset: () => {
        const { discreet, installHintDismissed, earnedBadges, gameBest } = get();
        set({ ...DEFAULTS, discreet, installHintDismissed, earnedBadges, gameBest });
      },
      keepBadges: (habitId, keys) => {
        const have = get().earnedBadges[habitId] ?? [];
        const add = keys.filter((k) => !have.includes(k));
        if (add.length) set({ earnedBadges: { ...get().earnedBadges, [habitId]: [...have, ...add] } });
      },
    }),
    {
      name: 'renwire.prefs',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      // v0 only had `discreet`; fill in the new defaults.
      migrate: (persisted) => ({ ...DEFAULTS, ...(persisted as Partial<typeof DEFAULTS>) }),
    },
  ),
);
