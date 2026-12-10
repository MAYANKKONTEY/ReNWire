import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TriggerPickers, type TriggerValue } from '@/components/TriggerPickers';
import { Mascot } from '@/components/Mascot';
import { Button, Card, ChipGroup, ErrorText, Field, Row, Screen, Stack, T } from '@/components/ui';
import { localParts } from '@/domain/dates';
import { labelFor, LOCATIONS, MOODS, type ActivityKey, type LocationKey, type MoodKey } from '@/domain/habits';
import { patternToTriggerText, timeBucket } from '@/domain/insights';
import { goBack } from '@/lib/nav';
import { useData } from '@/store/data';
import { habitName, useHabitProgress, useTz } from '@/store/hooks';
import { space } from '@/theme';

const WHEN = [
  { key: 'now', label: 'Just now' },
  { key: 'earlier', label: 'Earlier today' },
  { key: 'yesterday', label: 'Yesterday' },
] as const;

/** Non-judgmental slip flow: what happened → what triggered it → update the plan. */
export default function SlipScreen() {
  const p = useLocalSearchParams<{ habitId?: string; urgeId?: string; occurredAt?: string; mood?: string; location?: string; activity?: string }>();
  const habits = useData((s) => s.habits);
  const plans = useData((s) => s.plans);
  const logSlip = useData((s) => s.logSlip);
  const tz = useTz();
  const habit = habits.find((h) => h.id === p.habitId) ?? habits.find((h) => h.mode === 'primary');
  const progress = useHabitProgress(habit);

  const [when, setWhen] = useState<'now' | 'earlier' | 'yesterday'>('now');
  const [trigger, setTrigger] = useState<TriggerValue>({
    mood: (p.mood || null) as MoodKey | null,
    location: (p.location || null) as LocationKey | null,
    activity: (p.activity || null) as ActivityKey | null,
  });
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ occurredAt: string; updatePlan: boolean } | null>(null);

  if (!habit) return null;
  const taper = habit.quitMode === 'taper_with_doctor';

  function occurredAtFor(): string {
    if (p.occurredAt) return p.occurredAt;
    const ms = when === 'now' ? 0 : when === 'earlier' ? 3 * 3600_000 : 24 * 3600_000;
    return new Date(Date.now() - ms).toISOString();
  }

  async function save(updatePlan: boolean) {
    setSaving(true);
    setError(null);
    try {
      const occurredAt = occurredAtFor();
      await logSlip({ habitId: habit!.id, occurredAt, urgeLogId: p.urgeId || null, planUpdated: updatePlan, note, ...trigger });
      setSaved({ occurredAt, updatePlan });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  if (saved) {
    const hour = localParts(saved.occurredAt, tz).hour;
    const triggerText = patternToTriggerText(
      { bucket: timeBucket(hour), location: trigger.location, mood: trigger.mood },
      { location: (k) => labelFor(LOCATIONS, k), mood: (k) => labelFor(MOODS, k) },
    );
    const existing = plans.filter((x) => x.habitId === habit.id).length;
    return (
      <Screen
        footer={
          <>
            {saved.updatePlan ? (
              <Button
                label="Write the if-then plan"
                onPress={() =>
                  router.replace({
                    pathname: '/plan-editor',
                    params: { habitId: habit.id, trigger: triggerText, kind: trigger.mood ? 'mood' : trigger.location ? 'location' : 'time', hour: String(hour), days: '0,1,2,3,4,5,6' },
                  })
                }
              />
            ) : null}
            <Button kind={saved.updatePlan ? 'ghost' : 'primary'} label="Done" onPress={() => goBack()} />
          </>
        }>
        <Mascot mood="support" size={128} style={{ alignSelf: 'center', marginTop: 16 }} />
        <T v="title" center>
          Logged. You’re still in this.
        </T>
        <Card>
          <T v="heading">{Math.round((progress?.recoveryScore ?? 0) * 100)}% over the last {progress?.daysInWindow ?? 0} days</T>
          <T v="dim">
            {progress?.cleanDaysInWindow ?? 0} on-track days still count. One day changed — nothing reset.
          </T>
        </Card>
        {saved.updatePlan ? (
          <T v="dim">
            Next: decide what you’ll do the next time {triggerText}. {existing ? 'You can also tweak an existing plan from the Plan tab.' : ''}
          </T>
        ) : (
          <T v="dim">When you’re ready, the Plan tab is where this becomes a new “if… then…”.</T>
        )}
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <>
          <ErrorText error={error} />
          <Button label="Save & update my plan" onPress={() => save(true)} loading={saving} />
          <Button kind="ghost" label="Just save" onPress={() => save(false)} disabled={saving} />
        </>
      }>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">{taper ? 'Went over the plan' : 'A slip, not a fall'}</T>
        <Button kind="ghost" label="Close" onPress={() => goBack()} style={{ minHeight: 40 }} />
      </Row>
      <T v="dim">
        {taper
          ? `Tapering is rarely a straight line. Let’s note what happened with ${habitName(habit)} so you can adjust — and keep your doctor in the loop.`
          : `Slips are part of changing ${habitName(habit).toLowerCase()} — they’re information, not a verdict. What was going on?`}
      </T>

      {!p.occurredAt ? (
        <Stack gap={space.sm}>
          <T v="label">When</T>
          <ChipGroup options={WHEN} value={when} onChange={(v) => v && setWhen(v as typeof when)} />
        </Stack>
      ) : null}

      <TriggerPickers value={trigger} onChange={setTrigger} />
      <Field label="Anything else? (optional, encrypted)" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="e.g. Skipped dinner, argument with a friend, was alone all evening." />
    </Screen>
  );
}
