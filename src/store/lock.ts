import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { lockoutMs } from '@/lib/appLock';

interface LockState {
  enabled: boolean;
  biometrics: boolean;
  /** seconds in background before re-locking; 0 = immediately */
  lockAfterSec: number;
  failedAttempts: number;
  lockedUntil: number | null;
  locked: boolean;
  backgroundedAt: number | null;
  hydrated: boolean;
  setEnabled: (v: boolean) => void;
  setBiometrics: (v: boolean) => void;
  setLockAfter: (sec: number) => void;
  unlock: () => void;
  recordFailure: () => void;
  /** True while the app isn't active: drives the app-switcher privacy cover. Not persisted. */
  obscured: boolean;
  setObscured: (v: boolean) => void;
  onBackground: () => void;
  onForeground: () => void;
}

export const useLock = create<LockState>()(
  persist(
    (set, get) => ({
      enabled: false,
      biometrics: false,
      lockAfterSec: 0,
      failedAttempts: 0,
      lockedUntil: null,
      locked: false,
      backgroundedAt: null,
      hydrated: false,
      obscured: false,
      setObscured: (obscured) => set({ obscured }),
      setEnabled: (enabled) => set({ enabled, locked: false, biometrics: enabled ? get().biometrics : false }),
      setBiometrics: (biometrics) => set({ biometrics }),
      setLockAfter: (lockAfterSec) => set({ lockAfterSec }),
      unlock: () => set({ locked: false, failedAttempts: 0, lockedUntil: null }),
      recordFailure: () => {
        const failedAttempts = get().failedAttempts + 1;
        const wait = lockoutMs(failedAttempts);
        set({ failedAttempts, lockedUntil: wait ? Date.now() + wait : null });
      },
      onBackground: () => set({ backgroundedAt: Date.now() }),
      onForeground: () => {
        const { enabled, backgroundedAt, lockAfterSec } = get();
        if (enabled && backgroundedAt && Date.now() - backgroundedAt >= lockAfterSec * 1000) set({ locked: true });
        set({ backgroundedAt: null });
      },
    }),
    {
      name: 'renwire.lock',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        enabled: s.enabled,
        biometrics: s.biometrics,
        lockAfterSec: s.lockAfterSec,
        failedAttempts: s.failedAttempts,
        lockedUntil: s.lockedUntil,
      }),
      // Cold start: if the lock is on, start locked.
      onRehydrateStorage: () => (state) => {
        useLock.setState({ hydrated: true, locked: Boolean(state?.enabled) });
      },
    },
  ),
);
