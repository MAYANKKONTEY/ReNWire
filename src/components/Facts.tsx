import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AREA_META, type DailyFact, EVIDENCE_META, type Evidence, type Fact, factsFor, type Recovery } from '@/domain/harms';
import type { HabitKey } from '@/domain/habits';
import { colors, radius, space } from '@/theme';
import { Button, Card, Row, Stack, T } from './ui';

const PILL: Record<Evidence, string> = { strong: colors.accent, moderate: colors.textDim, mixed: colors.warn };

export function EvidencePill({ evidence }: { evidence: Evidence }) {
  return (
    <View style={[styles.pill, { borderColor: PILL[evidence] }]} accessibilityLabel={EVIDENCE_META[evidence].label}>
      <Text style={[styles.pillText, { color: PILL[evidence] }]}>{EVIDENCE_META[evidence].label}</Text>
    </View>
  );
}

export function WhenPill({ when }: { when: string }) {
  return (
    <View style={[styles.pill, { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}>
      <Text style={[styles.pillText, { color: colors.accent }]}>{when}</Text>
    </View>
  );
}

export function FactLine({ fact }: { fact: Fact }) {
  return (
    <Stack gap={4}>
      <T>{fact.text}</T>
      <Row>
        <EvidencePill evidence={fact.evidence} />
      </Row>
    </Stack>
  );
}

export function RecoveryLine({ item }: { item: Recovery }) {
  return (
    <Stack gap={4}>
      <T>{item.text}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        <WhenPill when={item.when} />
        <EvidencePill evidence={item.evidence} />
      </Row>
    </Stack>
  );
}

const openLearn = (habit: HabitKey) => router.push({ pathname: '/learn', params: { habit } });

/** Today: one fact a day about the primary habit. */
export function DailyFactCard({ habit, fact }: { habit: HabitKey; fact: DailyFact }) {
  const area = AREA_META[fact.area];
  return (
    <Card>
      <T v="label">
        {fact.kind === 'better' ? 'What comes back' : 'Today’s fact'} · {area.emoji} {area.label}
      </T>
      <T>{fact.text}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {fact.kind === 'better' ? <WhenPill when={fact.when} /> : null}
        <EvidencePill evidence={fact.evidence} />
      </Row>
      <Button kind="ghost" label="What it does & what comes back ›" onPress={() => openLearn(habit)} style={{ minHeight: 40 }} />
    </Card>
  );
}

/** Onboarding: a two-line preview of a habit's facts. */
export function FactsPeek({ habit }: { habit: HabitKey }) {
  const f = factsFor(habit);
  if (!f) return null;
  const first = f.better[0];
  return (
    <Card>
      <T v="label">What it does</T>
      <T v="dim">{f.summary}</T>
      {first ? (
        <T v="small">
          <Text style={{ color: colors.accent }}>What comes back: </Text>
          {first.text} ({first.when.toLowerCase()})
        </T>
      ) : null}
      <T v="small">Full details, with sources, are on the Learn page after setup.</T>
    </Card>
  );
}

const styles = StyleSheet.create({
  pill: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  pillText: { fontSize: 12, fontWeight: '600' },
});
