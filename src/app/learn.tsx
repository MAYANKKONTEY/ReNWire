import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { EmptyState } from '@/components/EmptyState';
import { FactLine, RecoveryLine } from '@/components/Facts';
import { Mascot } from '@/components/Mascot';
import { Button, Card, ChipGroup, Divider, Row, Screen, Stack, T } from '@/components/ui';
import { HABIT_KEYS, HABITS, type HabitKey } from '@/domain/habits';
import { AREA_META, EVIDENCE_META, type Evidence, factsFor, HARM_AREAS } from '@/domain/harms';
import { goBack } from '@/lib/nav';
import { useData } from '@/store/data';
import { habitName, usePrimary } from '@/store/hooks';
import { colors, space } from '@/theme';

/** What a habit does to your brain, looks, communication and relationships, and what comes back. */
export default function Learn() {
  const params = useLocalSearchParams<{ habit?: string }>();
  const habits = useData((s) => s.habits);
  const primary = usePrimary();
  const withFacts = habits.filter((h) => factsFor(h.key));
  const requested = HABIT_KEYS.find((k) => k === params.habit) ?? null;
  const [picked, setPicked] = useState<HabitKey | null>(requested ?? (factsFor(primary?.key) ? primary!.key : (withFacts[0]?.key ?? null)));
  const facts = factsFor(picked);
  const userHabit = habits.find((h) => h.key === picked);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">What it does</T>
        <Button kind="ghost" label="Done" onPress={goBack} style={{ minHeight: 40 }} />
      </Row>

      {withFacts.length > 1 ? (
        <ChipGroup
          options={withFacts.map((h) => ({ key: h.key, label: habitName(h), emoji: HABITS[h.key].emoji }))}
          value={picked}
          onChange={(v) => v && setPicked(v as HabitKey)}
        />
      ) : null}

      {!facts || !picked ? (
        <EmptyState mood="think" title="Nothing here yet" body="We only show facts we can back with sources, and we don’t have any for custom habits." />
      ) : (
        <>
          <Row style={{ gap: space.md, alignItems: 'center' }}>
            <Mascot mood="think" size={64} animate={false} />
            <Stack gap={2} style={{ flex: 1 }}>
              <T v="heading">
                {HABITS[picked].emoji} {userHabit ? habitName(userHabit) : HABITS[picked].label}
              </T>
              <T v="dim">{facts.summary}</T>
            </Stack>
          </Row>

          {facts.safety ? (
            <Card tone="warn">
              <T v="heading">Before you stop</T>
              <T>{facts.safety}</T>
            </Card>
          ) : null}

          {HARM_AREAS.map((area) => {
            const better = facts.better.filter((b) => b.area === area);
            return (
              <Card key={area}>
                <T v="heading">
                  {AREA_META[area].emoji} {AREA_META[area].label}
                </T>
                <T v="label">What it does</T>
                {facts.areas[area].map((f) => (
                  <FactLine key={f.text} fact={f} />
                ))}
                <Divider />
                <T v="label" style={{ color: colors.accent }}>
                  What comes back
                </T>
                {better.length ? better.map((b) => <RecoveryLine key={b.text} item={b} />) : <T v="small">No specific research on this yet.</T>}
              </Card>
            );
          })}

          {facts.myths?.length ? (
            <Card>
              <T v="heading">Myths</T>
              {facts.myths.map((mm) => (
                <Stack key={mm.claim} gap={2}>
                  <T style={{ color: colors.textDim, textDecorationLine: 'line-through' }}>{mm.claim}</T>
                  <T>{mm.truth}</T>
                </Stack>
              ))}
            </Card>
          ) : null}

          <Card>
            <T v="label">How to read the labels</T>
            {(Object.keys(EVIDENCE_META) as Evidence[]).map((e) => (
              <T key={e} v="small">
                <T v="small" style={{ color: colors.text }}>
                  {EVIDENCE_META[e].label}:
                </T>{' '}
                {EVIDENCE_META[e].hint}
              </T>
            ))}
          </Card>

          <Card>
            <T v="label">Sources</T>
            {facts.sources.map((src) => (
              <T key={src} v="small" selectable>
                • {src}
              </T>
            ))}
            <T v="small" style={{ color: colors.textFaint }}>
              General information, not medical advice. If you’re worried about your health, talk to a doctor.
            </T>
          </Card>
        </>
      )}
    </Screen>
  );
}
