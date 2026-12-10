import { useMemo } from 'react';

import { deviceTimeZone, diffDays, localDay } from '@/domain/dates';
import { habitLabel } from '@/domain/habits';
import { computeProgress } from '@/domain/progress';
import { unlockStatus } from '@/domain/priority';
import type { Habit } from '@/lib/types';
import { primaryHabit, todayFor, useData } from './data';

export const habitName = (h: Pick<Habit, 'key' | 'customLabel'>) => habitLabel(h.key, h.customLabel);

export function useTz() {
  return useData((s) => s.profile?.timezone) ?? deviceTimeZone();
}

export function usePrimary() {
  const habits = useData((s) => s.habits);
  return useMemo(() => primaryHabit(habits), [habits]);
}

export function useHabitProgress(habit: Habit | undefined) {
  const slips = useData((s) => s.slips);
  const profile = useData((s) => s.profile);
  return useMemo(() => {
    if (!habit) return null;
    const tz = profile?.timezone ?? deviceTimeZone();
    return computeProgress({
      trackingStartDay: localDay(habit.trackingStartedAt, tz),
      today: todayFor(profile),
      slipDays: slips.filter((s) => s.habitId === habit.id).map((s) => s.localDay),
    });
  }, [habit, slips, profile]);
}

export function useUnlock(habit: Habit | undefined, recoveryScore: number | undefined) {
  const profile = useData((s) => s.profile);
  return useMemo(() => {
    if (!habit?.primaryStartedAt || recoveryScore == null) return null;
    const tz = profile?.timezone ?? deviceTimeZone();
    const days = diffDays(localDay(habit.primaryStartedAt, tz), todayFor(profile)) + 1;
    return unlockStatus(days, recoveryScore);
  }, [habit, recoveryScore, profile]);
}
