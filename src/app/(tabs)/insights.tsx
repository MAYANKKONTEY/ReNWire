import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Heatmap } from '@/components/Heatmap';
import { Mascot } from '@/components/Mascot';
import { Bar, Button, Card, ChipGroup, Row, Screen, Stack, T } from '@/components/ui';
import { localParts } from '@/domain/dates';
import { ACTIVITIES, HABITS, labelFor, LOCATIONS, MOODS } from '@/domain/habits';
import { factsFor } from '@/domain/harms';
import { BUCKET_LABEL, computeInsights, MAPPING_DAYS, MIN_LOGS_FOR_INSIGHTS, mappingProgress, patternToTriggerText, type BreakdownRow } from '@/domain/insights';
import { todayFor, useData } from '@/store/data';
import { habitName, usePrimary, useTz } from '@/store/hooks';
import { colors, space } from '@/theme';

export default function Insights() {
  const habits = useData((s) => s.habits);
  const urges = useData((s) => s.urges);
  const profile = useData((s) => s.profile);
  const primary = usePrimary();
  const tz = useTz();
  const [habitId, setHabitId] = useState<string | null>(primary?.id ?? null);
  const habit = habits.find((h) => h.id === habitId) ?? primary;

  const logs = useMemo(
    () =>
      urges
        .filter((u) => u.habitId === habit?.id)
        .map((u) => ({ occurredAt: u.occurredAt, mood: u.mood, location: u.location, activity: u.activity, intensity: u.intensity, actedOn: u.actedOn })),
    [urges, habit],
  );
  const insights = useMemo(() => computeInsights(logs, tz), [logs, tz]);

  if (!habit) return null;
  const mapping = mappingProgress(localParts(habit.trackingStartedAt, tz).day, todayFor(profile));

  return (
    <Screen edges={['top']} contentStyle={{ paddingBottom: 120 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">Insights</T>
        {factsFor(habit.key) ? (
          <Button kind="ghost" label="What it does ›" onPress={() => router.push({ pathname: '/learn', params: { habit: habit.key } })} style={{ minHeight: 40 }} />
        ) : null}
      </Row>
      {habits.length > 1 ? (
        <ChipGroup
          options={habits.map((h) => ({ key: h.id, label: habitName(h), emoji: HABITS[h.key].emoji }))}
          value={habit.id}
          onChange={(v) => v && setHabitId(v as string)}
        />
      ) : null}

      {!mapping.complete ? (
        <Card tone="accent">
          <Row style={{ gap: space.md, alignItems: 'center' }}>
            <Mascot mood="think" size={64} animate={false} />
            <T v="heading" style={{ flex: 1 }}>
              Mapping in progress · {mapping.daysElapsed} of {MAPPING_DAYS} days
            </T>
          </Row>
          <T v="dim">
            {logs.length} urge{logs.length === 1 ? '' : 's'} logged so far. Patterns appear after a full week — keep logging, even the small ones.
          </T>
          <Bar value={mapping.daysElapsed / MAPPING_DAYS} />
        </Card>
      ) : logs.length < MIN_LOGS_FOR_INSIGHTS ? (
        <Card>
          <EmptyState mood="sleepy" title="Not enough logs yet" body={`Log at least ${MIN_LOGS_FOR_INSIGHTS} urges to see your patterns.`} />
        </Card>
      ) : null}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="label">When urges hit</T>
          <T v="small">{insights.total} logged · {insights.resisted} resisted</T>
        </Row>
        <Heatmap data={insights.heatmap} max={insights.heatmapMax} />
      </Card>

      {mapping.complete && insights.topPatterns.length > 0 ? (
        <Stack gap={space.sm}>
          <T v="label">Top trigger patterns</T>
          {insights.topPatterns.map((p, i) => {
            const trigger = patternToTriggerText(p, {
              location: (k) => labelFor(LOCATIONS, k),
              mood: (k) => labelFor(MOODS, k),
            });
            return (
              <Card key={i}>
                <T v="heading">
                  {BUCKET_LABEL[p.bucket]}
                  {p.location ? ` · ${labelFor(LOCATIONS, p.location)}` : ''}
                  {p.mood ? ` · ${MOODS.find((m) => m.key === p.mood)?.emoji ?? ''} ${labelFor(MOODS, p.mood)}` : ''}
                </T>
                <T v="dim">
                  {p.count} urges · avg intensity {p.avgIntensity}/10 · acted on {Math.round(p.actedRate * 100)}%
                </T>
                <Button
                  kind="secondary"
                  label="Make an if-then plan"
                  onPress={() =>
                    router.push({
                      pathname: '/plan-editor',
                      params: {
                        habitId: habit.id,
                        trigger: trigger,
                        kind: p.mood ? 'mood' : p.location ? 'location' : 'time',
                        hour: String(p.peakHour),
                        days: p.weekdays.length >= 4 ? '0,1,2,3,4,5,6' : p.weekdays.join(','),
                      },
                    })
                  }
                />
              </Card>
            );
          })}
        </Stack>
      ) : null}

      <Breakdown title="Mood" rows={insights.byMood} label={(k) => `${MOODS.find((m) => m.key === k)?.emoji ?? ''} ${labelFor(MOODS, k)}`} />
      <Breakdown title="Where" rows={insights.byLocation} label={(k) => labelFor(LOCATIONS, k)} />
      <Breakdown title="Doing" rows={insights.byActivity} label={(k) => labelFor(ACTIVITIES, k)} />
    </Screen>
  );
}

function Breakdown<K extends string>({ title, rows, label }: { title: string; rows: BreakdownRow<K>[]; label: (k: K) => string }) {
  if (rows.length === 0) return null;
  const max = rows[0].count;
  return (
    <Card>
      <T v="label">{title}</T>
      {rows.slice(0, 5).map((r) => (
        <View key={r.key} style={{ gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T>{label(r.key)}</T>
            <T v="small">
              {r.count} · acted {Math.round(r.actedRate * 100)}%
            </T>
          </Row>
          <Bar value={r.count / max} color={r.actedRate >= 0.5 ? colors.warn : colors.accent} />
        </View>
      ))}
    </Card>
  );
}
