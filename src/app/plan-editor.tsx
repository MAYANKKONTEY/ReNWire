import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { Button, Chip, ChipGroup, ErrorText, Field, Row, Screen, Stack, T, ToggleRow } from '@/components/ui';
import { HABITS, replacementsFor } from '@/domain/habits';
import { formatTime } from '@/domain/reminders';
import { goBack } from '@/lib/nav';
import { notificationsSupported } from '@/lib/notifications';
import type { TriggerKind } from '@/lib/types';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { habitName, usePrimary } from '@/store/hooks';
import { space } from '@/theme';

const KINDS: { key: TriggerKind; label: string }[] = [
  { key: 'time', label: 'A time' },
  { key: 'location', label: 'A place' },
  { key: 'mood', label: 'A feeling' },
  { key: 'activity', label: 'An activity' },
  { key: 'custom', label: 'Other' },
];
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = [0, 15, 30, 45];

/** Create/edit an if-then plan. Prefill via params from Insights or the slip flow. */
export default function PlanEditor() {
  const params = useLocalSearchParams<{ id?: string; habitId?: string; trigger?: string; kind?: TriggerKind; hour?: string; days?: string }>();
  const plans = useData((s) => s.plans);
  const habits = useData((s) => s.habits);
  const savePlan = useData((s) => s.savePlan);
  const deletePlan = useData((s) => s.deletePlan);
  const lead = usePrefs((s) => s.reminderLead);
  const primary = usePrimary();
  const existing = plans.find((p) => p.id === params.id);

  const initialHour = existing?.riskWindowStart ? Number(existing.riskWindowStart.slice(0, 2)) : params.hour ? Number(params.hour) : null;
  const [habitId, setHabitId] = useState(existing?.habitId ?? params.habitId ?? primary?.id ?? habits[0]?.id);
  const [kind, setKind] = useState<TriggerKind>(existing?.triggerKind ?? params.kind ?? 'custom');
  const [trigger, setTrigger] = useState(existing?.triggerText ?? params.trigger ?? '');
  const [action, setAction] = useState(existing?.actionText ?? '');
  const [replacementKey, setReplacementKey] = useState<string | null>(existing?.replacementKey ?? null);
  const [hasWindow, setHasWindow] = useState(existing ? !!existing.riskWindowStart : initialHour !== null);
  const [hour, setHour] = useState<number>(initialHour ?? 21);
  const [minute, setMinute] = useState<number>(existing?.riskWindowStart ? Number(existing.riskWindowStart.slice(3, 5)) : 0);
  const [days, setDays] = useState<number[]>(
    existing?.riskDays ?? (params.days ? params.days.split(',').map(Number).filter((d) => d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6]),
  );
  const [notify, setNotify] = useState(existing?.notify ?? notificationsSupported);
  const [active, setActive] = useState(existing?.active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const habit = habits.find((h) => h.id === habitId);
  const suggestions = useMemo(() => (habit ? replacementsFor(habit.key) : []), [habit]);
  const valid = !!habit && trigger.trim().length >= 3 && action.trim().length >= 3 && (!hasWindow || days.length > 0);

  async function save() {
    if (!habit) return;
    setSaving(true);
    setError(null);
    try {
      const { reminders } = await savePlan({
        id: existing?.id,
        habitId: habit.id,
        triggerKind: kind,
        triggerText: trigger,
        actionText: action,
        replacementKey,
        riskWindowStart: hasWindow ? formatTime(hour, minute) : null,
        riskDays: hasWindow ? [...days].sort() : [],
        notify: hasWindow && notify,
        active,
      });
      const notice =
        reminders === 'denied'
          ? 'Plan saved. Reminders are off because notifications aren’t allowed — turn them on in your phone’s settings.'
          : reminders === 'partial'
            ? 'Plan saved. You’ve hit the phone’s limit for scheduled reminders, so only some days got one. Turn off reminders on plans you no longer need.'
            : null;
      if (notice) Alert.alert('Reminders', notice);
      goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  function remove() {
    if (!existing) return;
    const go = async () => {
      await deletePlan(existing.id);
      goBack();
    };
    if (Platform.OS === 'web') return window.confirm('Delete this plan?') && go();
    Alert.alert('Delete this plan?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  }

  return (
    <Screen
      footer={
        <>
          <ErrorText error={error} />
          <Button label="Save plan" onPress={save} loading={saving} disabled={!valid} />
          {existing ? <Button kind="danger" label="Delete" onPress={remove} /> : null}
        </>
      }>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">{existing ? 'Edit plan' : 'If-then plan'}</T>
        <Button kind="ghost" label="Close" onPress={() => goBack()} style={{ minHeight: 40 }} />
      </Row>

      {habits.length > 1 && !existing ? (
        <ChipGroup options={habits.map((h) => ({ key: h.id, label: habitName(h), emoji: HABITS[h.key].emoji }))} value={habitId ?? null} onChange={(v) => v && setHabitId(v as string)} />
      ) : null}

      <Stack gap={space.sm}>
        <T v="label">The trigger is…</T>
        <ChipGroup options={KINDS} value={kind} onChange={(v) => v && setKind(v as TriggerKind)} />
      </Stack>
      <Field label="If…" value={trigger} onChangeText={setTrigger} multiline maxLength={300} placeholder="it’s after 10pm and I’m in bed with my phone" />
      <Field label="then I will…" value={action} onChangeText={setAction} multiline maxLength={300} placeholder="put my phone on the kitchen counter" />

      <Stack gap={space.sm}>
        <T v="label">Ideas that work for {habit ? habitName(habit).toLowerCase() : 'this'}</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {suggestions.map((r) => (
            <Chip
              key={r.key}
              label={r.label}
              selected={replacementKey === r.key}
              onPress={() => {
                setReplacementKey(r.key);
                setAction(r.label.charAt(0).toLowerCase() + r.label.slice(1));
              }}
            />
          ))}
        </Row>
      </Stack>

      <ToggleRow label="This happens at a predictable time" hint={`Get a nudge ${lead} minutes before.`} value={hasWindow} onChange={setHasWindow} />
      {hasWindow ? (
        <Stack gap={space.sm}>
          <T v="label">Risky time starts at {formatTime(hour, minute)}</T>
          <Row style={{ flexWrap: 'wrap' }}>
            {HOURS.map((h) => (
              <Chip key={h} label={String(h).padStart(2, '0')} selected={hour === h} onPress={() => setHour(h)} />
            ))}
          </Row>
          <Row>
            {MINUTES.map((m) => (
              <Chip key={m} label={`:${String(m).padStart(2, '0')}`} selected={minute === m} onPress={() => setMinute(m)} />
            ))}
          </Row>
          <T v="label">On</T>
          {/* Seven equal-width chips so the row fits a 320 px phone without clipping Saturday. */}
          <Row gap={6}>
            {DAYS.map((d, i) => (
              <Chip
                key={i}
                label={d}
                accessibilityLabel={DAY_NAMES[i]}
                style={{ flex: 1, paddingHorizontal: 0, alignItems: 'center' }}
                selected={days.includes(i)}
                onPress={() => setDays((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]))}
              />
            ))}
          </Row>
          <ToggleRow
            label={`Remind me ${lead} minutes before`}
            hint={notificationsSupported ? 'Notification text is neutral — it never mentions your habit.' : 'Available in the iOS and Android apps.'}
            value={notify && notificationsSupported}
            disabled={!notificationsSupported}
            onChange={setNotify}
          />
        </Stack>
      ) : null}

      {existing ? <ToggleRow label="Active" value={active} onChange={setActive} /> : null}
    </Screen>
  );
}
