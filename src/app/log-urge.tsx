import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TriggerPickers, type TriggerValue } from '@/components/TriggerPickers';
import { Mascot } from '@/components/Mascot';
import { Button, Card, Chip, ChipGroup, ErrorText, Field, Row, Scale, Screen, Stack, T } from '@/components/ui';
import { HABITS } from '@/domain/habits';
import { goBack } from '@/lib/nav';
import { useData } from '@/store/data';
import { habitName, usePrimary } from '@/store/hooks';
import { space } from '@/theme';

const WHEN = [
  { key: '0', label: 'Just now' },
  { key: '15', label: '15 min ago' },
  { key: '60', label: '1 hour ago' },
  { key: '180', label: '3 hours ago' },
] as const;

/** Quick urge log: time is automatic; everything else is a tap. */
export default function LogUrge() {
  const params = useLocalSearchParams<{ habitId?: string }>();
  const habits = useData((s) => s.habits);
  const logUrge = useData((s) => s.logUrge);
  const primary = usePrimary();
  const [habitId, setHabitId] = useState(params.habitId ?? primary?.id ?? habits[0]?.id);
  const [intensity, setIntensity] = useState<number | null>(null);
  const [trigger, setTrigger] = useState<TriggerValue>({ mood: null, location: null, activity: null });
  const [actedOn, setActedOn] = useState<boolean | null>(null);
  const [minutesAgo, setMinutesAgo] = useState('0');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const habit = habits.find((h) => h.id === habitId);

  async function save() {
    if (!habit || intensity === null || actedOn === null) return;
    setSaving(true);
    setError(null);
    try {
      const occurredAt = new Date(Date.now() - Number(minutesAgo) * 60_000).toISOString();
      const urgeId = await logUrge({ habitId: habit.id, intensity, actedOn, source: 'manual', occurredAt, note, ...trigger });
      // Acting on an urge for a habit you're working on = a slip; for awareness habits it's just data.
      if (actedOn && habit.mode === 'primary') {
        router.replace({
          pathname: '/slip',
          params: { habitId: habit.id, urgeId, occurredAt, mood: trigger.mood ?? '', location: trigger.location ?? '', activity: trigger.activity ?? '' },
        });
        return;
      }
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <Screen footer={<Button label="Done" onPress={() => goBack()} />}>
        <Mascot mood={actedOn ? 'think' : 'cheer'} size={140} style={{ alignSelf: 'center', marginTop: 32 }} />
        <T v="title" center>
          {actedOn ? 'Logged.' : 'That urge didn’t win.'}
        </T>
        <T v="dim" center>
          {actedOn
            ? 'Noticing is the first step — every log makes your patterns clearer.'
            : 'Every urge you ride out teaches your brain the craving passes on its own.'}
        </T>
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <>
          <ErrorText error={error} />
          <Button label="Save" onPress={save} loading={saving} disabled={!habit || intensity === null || actedOn === null} />
        </>
      }>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">Log an urge</T>
        <Button kind="ghost" label="Close" onPress={() => goBack()} style={{ minHeight: 40 }} />
      </Row>

      {habits.length > 1 ? (
        <ChipGroup options={habits.map((h) => ({ key: h.id, label: habitName(h), emoji: HABITS[h.key].emoji }))} value={habitId ?? null} onChange={(v) => v && setHabitId(v as string)} />
      ) : null}

      <Stack gap={space.sm}>
        <T v="label">How strong? (1–10)</T>
        <Scale label="Intensity" value={intensity} onChange={setIntensity} max={10} lowLabel="Mild" highLabel="Overwhelming" />
      </Stack>

      <TriggerPickers value={trigger} onChange={setTrigger} />

      <Stack gap={space.sm}>
        <T v="label">Did you act on it?</T>
        <Row>
          <Chip label="No — I rode it out" selected={actedOn === false} onPress={() => setActedOn(false)} />
          <Chip label="Yes" selected={actedOn === true} onPress={() => setActedOn(true)} />
        </Row>
      </Stack>

      <Stack gap={space.sm}>
        <T v="label">When</T>
        <ChipGroup options={WHEN} value={minutesAgo} onChange={(v) => setMinutesAgo((v as string) ?? '0')} />
      </Stack>

      <Field label="Note (optional, encrypted)" value={note} onChangeText={setNote} multiline maxLength={1000} />

      {habit?.mode !== 'primary' ? (
        <Card>
          <T v="small">{habit ? habitName(habit) : 'This habit'} is in awareness mode — logs build your map but don’t affect a score yet.</T>
        </Card>
      ) : null}
    </Screen>
  );
}
