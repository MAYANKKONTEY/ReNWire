import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Badge } from '@/components/Badge';
import { Calendar30 } from '@/components/Calendar30';
import { Mascot } from '@/components/Mascot';
import { ScoreRing } from '@/components/ScoreRing';
import { Bar, Button, Card, ChipGroup, Row, Screen, Stack, T } from '@/components/ui';
import { HABITS, labelFor, LOCATIONS, MOODS } from '@/domain/habits';
import { computeMilestones, nextMilestone } from '@/domain/milestones';
import { UNLOCK_MIN_DAYS, UNLOCK_MIN_SCORE } from '@/domain/priority';
import { computeSavings, formatMinutes, formatMoney } from '@/domain/progress';
import { useData } from '@/store/data';
import { habitName, useHabitProgress, usePrimary, useUnlock } from '@/store/hooks';
import { usePrefs } from '@/store/prefs';
import { colors, space } from '@/theme';

export default function ProgressTab() {
  const habits = useData((s) => s.habits);
  const urges = useData((s) => s.urges);
  const slips = useData((s) => s.slips);
  const plans = useData((s) => s.plans);
  const currency = useData((s) => s.profile?.currency ?? 'USD');
  const primary = usePrimary();
  const [habitId, setHabitId] = useState<string | null>(primary?.id ?? null);
  const habit = habits.find((h) => h.id === habitId) ?? primary;
  const p = useHabitProgress(habit);
  const unlock = useUnlock(habit?.mode === 'primary' ? habit : undefined, p?.recoveryScore);

  const resisted = useMemo(() => urges.filter((u) => u.habitId === habit?.id && !u.actedOn).length, [urges, habit]);
  const recentSlips = useMemo(() => slips.filter((s) => s.habitId === habit?.id).slice(0, 5), [slips, habit]);
  const sosSessions = useMemo(() => urges.filter((u) => u.habitId === habit?.id && u.source === 'sos').length, [urges, habit]);
  const plansMade = plans.filter((x) => x.habitId === habit?.id).length;
  const kept = usePrefs((s) => (habit ? s.earnedBadges[habit.id] : undefined));
  const milestones = useMemo(
    () => computeMilestones({ totalCleanDays: p?.totalCleanDays ?? 0, urgesResisted: resisted, sosSessions, plansMade }, kept),
    [p?.totalCleanDays, resisted, sosSessions, plansMade, kept],
  );
  const earnedKeys = milestones.filter((m) => m.earned).map((m) => m.key).join(',');
  useEffect(() => {
    if (habit && earnedKeys) usePrefs.getState().keepBadges(habit.id, earnedKeys.split(','));
  }, [habit, earnedKeys]);

  if (!habit || !p) return null;
  const def = HABITS[habit.key];
  const savings = computeSavings({
    kind: def.savings,
    baselinePerDay: habit.frequencyPerDay,
    perUnit: def.savings === 'money' ? habit.costPerUnit : habit.minutesPerUnit,
    cleanDays: p.totalCleanDays,
  });

  return (
    <Screen edges={['top']} contentStyle={{ paddingBottom: 120 }}>
      <T v="title">Progress</T>
      {habits.length > 1 ? (
        <ChipGroup options={habits.map((h) => ({ key: h.id, label: habitName(h), emoji: HABITS[h.key].emoji }))} value={habit.id} onChange={(v) => v && setHabitId(v as string)} />
      ) : null}

      <View style={{ alignItems: 'center', gap: space.sm }}>
        <ScoreRing value={p.recoveryScore} size={180} />
        <T v="dim" center>
          {p.cleanDaysInWindow} of the last {p.daysInWindow} day{p.daysInWindow === 1 ? '' : 's'} on track.
          {'\n'}A slip changes one day — never the whole score.
        </T>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Stat label="Longest streak" value={`${p.longestStreak} d`} />
        <Stat label="Current run" value={`${p.currentStreak} d`} />
        <Stat label="Clean days" value={`${p.totalCleanDays}`} />
        <Stat label="Urges resisted" value={`${resisted}`} hint="last 90 days" />
        {savings ? (
          <Stat
            label={savings.kind === 'money' ? 'Money saved' : 'Time back'}
            value={savings.kind === 'money' ? formatMoney(savings.amount, currency) : formatMinutes(savings.amount)}
          />
        ) : def.savings ? (
          <Card style={{ flexBasis: '47%', flexGrow: 1 }}>
            <T v="small">{def.savings === 'money' ? 'Add a cost to see money saved' : 'Add minutes per session to see time saved'}</T>
            <Button kind="ghost" label="Add" onPress={() => router.push('/account/habits')} style={{ minHeight: 36 }} />
          </Card>
        ) : null}
      </View>

      <Card>
        <T v="label">Last 30 days</T>
        <Calendar30 cells={p.calendar} />
        <Row gap={space.md}>
          <Legend color={colors.clean} label="On track" />
          <Legend color={colors.slip} label="Slip" />
          <Legend color={colors.surface} label="Before start" />
        </Row>
      </Card>

      <Milestones list={milestones} />

      {unlock ? (
        <Card tone={unlock.eligible ? 'accent' : undefined}>
          <T v="label">Next habit</T>
          {unlock.eligible ? (
            <>
              <T>You’ve unlocked your next habit.</T>
              <Button kind="secondary" label="Choose next habit" onPress={() => router.push('/account/habits')} />
            </>
          ) : (
            <T v="dim">
              Unlocks after {UNLOCK_MIN_DAYS} days at {UNLOCK_MIN_SCORE * 100}% or higher.{' '}
              {unlock.daysRemaining > 0 ? `${unlock.daysRemaining} days to go.` : ''} {unlock.scoreMet ? 'Score ✓' : 'Score not there yet — that’s okay.'}
            </T>
          )}
        </Card>
      ) : null}

      {recentSlips.length > 0 ? (
        <Card>
          <T v="label">Recent slips — what was going on</T>
          {recentSlips.map((s) => (
            <T key={s.id} v="dim">
              {s.localDay} · {[s.mood && labelFor(MOODS, s.mood), s.location && labelFor(LOCATIONS, s.location)].filter(Boolean).join(', ') || 'no trigger noted'}
              {s.planUpdated ? ' · plan updated ✓' : ''}
            </T>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function Milestones({ list }: { list: ReturnType<typeof computeMilestones> }) {
  const earned = list.filter((m) => m.earned).length;
  const next = nextMilestone(list);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Stack gap={2} style={{ flex: 1 }}>
          <T v="label">Badges</T>
          <T v="heading">
            {earned} of {list.length} earned
          </T>
          <T v="small">Badges count what can’t be undone. A slip never takes one away.</T>
        </Stack>
        <Mascot mood={earned > 0 ? 'proud' : 'happy'} size={64} animate={false} />
      </Row>
      {next ? (
        <Stack gap={4}>
          <T v="small">
            Next: {next.title} — {next.hint}
          </T>
          <Bar value={next.progress} />
        </Stack>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs }}>
        {list.map((m) => (
          <Badge key={m.key} m={m} size={56} />
        ))}
      </View>
    </Card>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card style={{ flexBasis: '47%', flexGrow: 1, gap: 2 }}>
      <T v="small">{label}</T>
      <T v="pixel" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </T>
      {hint ? <T v="small" style={{ color: colors.textFaint }}>{hint}</T> : null}
    </Card>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, borderWidth: 1, borderColor: colors.border }} />
      <T v="small">{label}</T>
    </Row>
  );
}
