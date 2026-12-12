import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';

import { FactsPeek } from '@/components/Facts';
import { StepHeader } from '@/components/StepHeader';
import { Button, Card, ChipGroup, Field, Row, Scale, Screen, Stack, T, ToggleRow } from '@/components/ui';
import { HABITS, SUBSTANCE_LABELS, SUBSTANCES, type Substance } from '@/domain/habits';
import { SAFETY_COPY } from '@/domain/safety';
import { draftErrors, draftLabel, safetyOf, useOnboarding } from '@/store/onboarding';
import { colors, space } from '@/theme';

/** Quick answers for "how often". Values sit on the priority engine's log scale (capped at 20/day). */
const FREQ = [
  { key: '0.3', label: 'A few times a week' },
  { key: '1', label: 'About once a day' },
  { key: '3', label: '2–4 a day' },
  { key: '7', label: '5–10 a day' },
  { key: '15', label: '10–20 a day' },
  { key: '25', label: '20+ a day' },
] as const;
type FreqKey = (typeof FREQ)[number]['key'];

/** Step 2: per-habit questions. One habit per screen: /onboarding/details?i=N */
export default function HabitDetails() {
  const { i } = useLocalSearchParams<{ i: string }>();
  const idx = Math.max(0, Number(i) || 0);
  const { order, drafts, updateDraft } = useOnboarding();
  const clientKey = order[idx];
  const d = clientKey ? drafts[clientKey] : undefined;
  const errors = useMemo(() => (d ? draftErrors(d) : []), [d]);
  const [moreOpen, setMoreOpen] = useState(false);

  if (!d) {
    // Deep-linked with a stale index (e.g. after removing a habit).
    return (
      <Screen>
        <T v="title">Nothing to fill in here</T>
        <Button label="Back to habit list" onPress={() => router.replace('/onboarding')} />
      </Screen>
    );
  }

  const def = HABITS[d.key];
  const others = order.filter((k) => k !== clientKey);
  const isLast = idx === order.length - 1;
  const safety = safetyOf(d);
  const patch = (p: Parameters<typeof updateDraft>[1]) => updateDraft(clientKey, p);

  function next() {
    if (!isLast) return router.push({ pathname: '/onboarding/details', params: { i: String(idx + 1) } });
    const needsSafety = order.some((k) => safetyOf(drafts[k]).level !== 'ok');
    router.push(needsSafety ? '/onboarding/safety' : '/onboarding/why');
  }

  return (
    <Screen
      footer={
        <>
          {errors.length > 0 ? <T v="small">Still needed: {errors.join(', ')}</T> : null}
          <Button label={isLast ? 'Continue' : 'Next habit'} disabled={errors.length > 0} onPress={next} />
        </>
      }>
      <StepHeader step={2} of={5} title={`${def.emoji}  ${draftLabel(d)}`} subtitle={`Habit ${idx + 1} of ${order.length}. Rough answers are fine.`} />
      <FactsPeek habit={d.key} />

      <Stack gap={space.sm}>
        <T v="label">How often? ({def.unit})</T>
        <ChipGroup<FreqKey>
          options={FREQ}
          value={FREQ.find((f) => f.key === d.frequencyPerDay)?.key ?? null}
          onChange={(v) => patch({ frequencyPerDay: typeof v === 'string' ? v : '' })}
        />
        <Field
          label="Or type a number per day"
          keyboardType="decimal-pad"
          value={d.frequencyPerDay}
          onChangeText={(v) => patch({ frequencyPerDay: v })}
          placeholder="e.g. 3, or 0.5 for every other day"
        />
      </Stack>

      <Stack gap={space.sm}>
        <T v="label">How much harm does it cause you?</T>
        <Scale label="Harm" value={d.harm} onChange={(v) => patch({ harm: v })} lowLabel="A little" highLabel="A lot" />
      </Stack>
      <Stack gap={space.sm}>
        <T v="label">How ready are you to stop?</T>
        <Scale label="Readiness" value={d.readiness} onChange={(v) => patch({ readiness: v })} lowLabel="Not yet" highLabel="Very ready" />
      </Stack>

      {others.length > 0 ? (
        <Stack gap={space.sm}>
          <T v="label">Does this tend to trigger any of these?</T>
          <ChipGroup
            multi
            options={others.map((k) => ({ key: k, label: draftLabel(drafts[k]), emoji: HABITS[drafts[k].key].emoji }))}
            value={d.triggers}
            onChange={(v) => patch({ triggers: (v as string[]) ?? [] })}
          />
          <T v="small">e.g. late-night scrolling → porn. Habits that set off others get priority.</T>
        </Stack>
      ) : null}

      {d.key === 'drugs' ? (
        <Stack gap={space.sm}>
          <T v="label">Which substances?</T>
          <ChipGroup
            multi
            options={SUBSTANCES.map((s) => ({ key: s, label: SUBSTANCE_LABELS[s] }))}
            value={d.substances}
            onChange={(v) => patch({ substances: ((v as Substance[]) ?? []) })}
          />
        </Stack>
      ) : null}

      {def.needsSafetyScreen ? (
        <ToggleRow label="Most days in the past month?" hint="Helps us check whether stopping needs medical support." value={d.dailyUse} onChange={(v) => patch({ dailyUse: v })} />
      ) : null}

      {safety.level === 'block' ? (
        <Card tone="warn">
          <T v="heading">Medical support recommended</T>
          <T v="dim">{SAFETY_COPY.body}</T>
        </Card>
      ) : safety.level === 'warn' ? (
        <Card tone="warn">
          <T v="dim">{SAFETY_COPY.warn}</T>
        </Card>
      ) : null}

      {moreOpen ? (
        <Stack>
          <Field label="For how many years? (optional)" keyboardType="decimal-pad" value={d.years} onChangeText={(v) => patch({ years: v })} placeholder="e.g. 2" />
          {def.savings ? (
            <Field
              label={`${def.savingsUnitLabel} (optional)`}
              keyboardType="decimal-pad"
              value={def.savings === 'money' ? d.costPerUnit : d.minutesPerUnit}
              onChangeText={(v) => patch(def.savings === 'money' ? { costPerUnit: v } : { minutesPerUnit: v })}
              hint={def.savings === 'money' ? 'Used to show money saved. Currency can be changed in Settings.' : 'Used to show time saved.'}
            />
          ) : null}
        </Stack>
      ) : (
        <Button kind="ghost" label={def.savings ? '+ Add years and cost (optional)' : '+ Add how many years (optional)'} onPress={() => setMoreOpen(true)} />
      )}

      <Row>
        <T v="small" style={{ color: colors.textFaint }}>
          You can change these later.
        </T>
      </Row>
    </Screen>
  );
}
