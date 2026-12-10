import { useMemo, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { PriorityList } from '@/components/PriorityList';
import { Button, Card, ErrorText, Field, Row, Screen, Stack, T } from '@/components/ui';
import { HABITS } from '@/domain/habits';
import { explainRanking, rankHabits, UNLOCK_MIN_DAYS, UNLOCK_MIN_SCORE } from '@/domain/priority';
import { goBack } from '@/lib/nav';
import { useData } from '@/store/data';
import { habitName, useHabitProgress, usePrimary, useUnlock } from '@/store/hooks';
import { space } from '@/theme';

/** Current ranking, switching focus (override / unlock), and per-habit costs. */
export default function HabitsSettings() {
  const habits = useData((s) => s.habits);
  const { setPrimary, updateHabit } = useData.getState();
  const primary = usePrimary();
  const progress = useHabitProgress(primary);
  const unlock = useUnlock(primary, progress?.recoveryScore);
  const [error, setError] = useState<string | null>(null);

  const results = useMemo(
    () => rankHabits(habits.map((h) => ({ id: h.id, harm: h.harm, readiness: h.readiness, frequencyPerDay: h.frequencyPerDay, triggers: h.triggers }))),
    [habits],
  );
  const name = (id: string) => {
    const h = habits.find((x) => x.id === id);
    return h ? habitName(h) : '';
  };
  const explanation = useMemo(
    () =>
      explainRanking(results, {
        label: name,
        raw: (id) => habits.find((h) => h.id === id)!,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [results, habits],
  );

  function choose(id: string) {
    if (id === primary?.id) return;
    const target = habits.find((h) => h.id === id);
    if (!target) return;
    const early = !unlock?.eligible;
    const body = early
      ? `You haven’t hit ${UNLOCK_MIN_DAYS} days at ${UNLOCK_MIN_SCORE * 100}% yet. Switching now is allowed, but focusing on one habit for a full month works best. ${primary ? habitName(primary) : 'Your current habit'} will move to maintenance (still tracked).`
      : `${primary ? habitName(primary) : 'Your current habit'} moves to maintenance — you’ll keep tracking it.`;
    const go = () =>
      setPrimary(id, results[0]?.id !== id).catch((e) => setError(e instanceof Error ? e.message : 'Could not switch'));
    if (Platform.OS === 'web') return window.confirm(`Focus on ${habitName(target)}?\n\n${body}`) && go();
    Alert.alert(`Focus on ${habitName(target)}?`, body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Switch', onPress: go },
    ]);
  }

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">Habits & priority</T>
        <Button kind="ghost" label="Done" onPress={() => goBack()} style={{ minHeight: 40 }} />
      </Row>
      {unlock ? (
        <Card tone={unlock.eligible ? 'accent' : undefined}>
          <T v="dim">
            {unlock.eligible
              ? 'You’ve unlocked the next habit. Tap one below to make it your focus.'
              : `Next habit unlocks after ${UNLOCK_MIN_DAYS} days at ${UNLOCK_MIN_SCORE * 100}%+ (${unlock.daysRemaining} days to go${unlock.scoreMet ? '' : ', score below 80%'}).`}
          </T>
        </Card>
      ) : null}

      <PriorityList results={results} label={name} primaryId={primary?.id ?? null} onSelect={choose} />
      <Card>
        <Stack gap={space.sm}>
          {explanation.map((l, i) => (
            <T key={i} v={i === 0 ? 'body' : 'dim'}>
              {l}
            </T>
          ))}
        </Stack>
      </Card>
      <ErrorText error={error} />

      <T v="label">Savings settings</T>
      {habits
        .filter((h) => HABITS[h.key].savings)
        .map((h) => (
          <SavingsRow key={h.id} habitId={h.id} onSave={(v) => updateHabit(h.id, HABITS[h.key].savings === 'money' ? { costPerUnit: v } : { minutesPerUnit: v }).catch((e) => setError(e.message))} />
        ))}
    </Screen>
  );
}

function SavingsRow({ habitId, onSave }: { habitId: string; onSave: (v: number | null) => void }) {
  const h = useData((s) => s.habits.find((x) => x.id === habitId))!;
  const def = HABITS[h.key];
  const current = def.savings === 'money' ? h.costPerUnit : h.minutesPerUnit;
  const [value, setValue] = useState(current != null ? String(current) : '');
  const parsed = value.trim() === '' ? null : Number(value.replace(',', '.'));
  const valid = parsed === null || (Number.isFinite(parsed) && parsed >= 0);
  return (
    <Row style={{ alignItems: 'flex-end' }}>
      <Field label={`${def.emoji} ${habitName(h)} — ${def.savingsUnitLabel}`} value={value} onChangeText={setValue} keyboardType="decimal-pad" style={{ minWidth: 120 }} />
      <Button kind="secondary" label="Save" disabled={!valid} onPress={() => onSave(parsed)} />
    </Row>
  );
}
