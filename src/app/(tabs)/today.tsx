import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { DailyFactCard } from '@/components/Facts';
import { Mascot } from '@/components/Mascot';
import { ScoreRing } from '@/components/ScoreRing';
import { Bar, Button, Card, Row, Screen, Stack, T } from '@/components/ui';
import { InstallCard, OfflineNotice } from '@/components/WebApp';
import { localParts } from '@/domain/dates';
import { HABITS } from '@/domain/habits';
import { dailyFact } from '@/domain/harms';
import { MAPPING_DAYS, mappingProgress } from '@/domain/insights';
import { isLockedText } from '@/lib/keyStore';
import { appDisplayName } from '@/lib/notifications';
import { todayFor, useData } from '@/store/data';
import { habitName, useHabitProgress, usePrimary, useTz, useUnlock } from '@/store/hooks';
import { usePrefs } from '@/store/prefs';
import { colors, space } from '@/theme';

export default function Today() {
  const profile = useData((s) => s.profile);
  const habits = useData((s) => s.habits);
  const plans = useData((s) => s.plans);
  const urges = useData((s) => s.urges);
  const slips = useData((s) => s.slips);
  const offline = useData((s) => s.offline);
  const installHintDismissed = usePrefs((s) => s.installHintDismissed);
  const keyState = useData((s) => s.keyState);
  const discreet = usePrefs((s) => s.discreet);
  const tz = useTz();
  const primary = usePrimary();
  const progress = useHabitProgress(primary);
  const unlock = useUnlock(primary, progress?.recoveryScore);

  const today = todayFor(profile);
  const mapping = primary ? mappingProgress(localParts(primary.trackingStartedAt, tz).day, today) : null;
  const awareness = habits.filter((h) => h.mode !== 'primary');
  const todaysUrges = urges.filter((u) => localParts(u.occurredAt, tz).day === today);
  const resistedToday = todaysUrges.filter((u) => !u.actedOn).length;
  const slippedToday = slips.some((x) => x.habitId === primary?.id && x.localDay === today);
  const mood = slippedToday ? 'support' : resistedToday > 0 ? 'cheer' : 'happy';
  const fact = dailyFact(primary?.key, today);

  // The plan most relevant right now: one whose risk window starts within ±2h, else most used.
  const nowPlan = useMemo(() => {
    const mine = plans.filter((p) => p.active && p.habitId === primary?.id);
    const now = localParts(new Date(), tz);
    const minutesNow = now.hour * 60 + now.minute;
    const soon = mine.find((p) => {
      if (!p.riskWindowStart || !p.riskDays.includes(now.weekday)) return false;
      const [h, m] = p.riskWindowStart.split(':').map(Number);
      return Math.abs(h * 60 + m - minutesNow) <= 120;
    });
    return soon ?? [...mine].sort((a, b) => b.timesUsed - a.timesUsed)[0];
  }, [plans, primary, tz]);

  if (!primary) {
    return (
      <Screen>
        <EmptyState mood="think" title="No primary habit" body="Pick one habit to focus on. Wren will keep you company.">
          <Button label="Choose a habit" onPress={() => router.push('/account/habits')} />
        </EmptyState>
      </Screen>
    );
  }

  const taper = primary.quitMode === 'taper_with_doctor';

  return (
    <Screen edges={['top']} contentStyle={{ paddingBottom: 120 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <T v="label">{appDisplayName(discreet)}</T>
          <T v="title">{profile?.displayName ? `Hey ${profile.displayName}` : 'Today'}</T>
        </View>
        <Mascot mood={mood} size={64} />
      </Row>

      {offline ? <OfflineNotice /> : null}

      {keyState === 'needs_import' ? (
        <Card tone="warn">
          <T v="heading">Your notes are locked on this device</T>
          <T v="dim">Enter your recovery key to read your plans and notes here.</T>
          <Button kind="secondary" label="Enter recovery key" onPress={() => router.push({ pathname: '/account/recovery-key', params: { mode: 'import' } })} />
        </Card>
      ) : null}

      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Stack gap={4} style={{ flex: 1 }}>
            <T v="label">Primary focus</T>
            <T v="heading">
              {HABITS[primary.key].emoji} {habitName(primary)}
            </T>
            {taper ? (
              <T v="small" style={{ color: colors.warn }}>
                Taper with doctor
              </T>
            ) : null}
            <T v="dim">Day {progress?.totalDaysTracked ?? 1}</T>
            <T v="small">
              {resistedToday > 0 ? `${resistedToday} urge${resistedToday === 1 ? '' : 's'} resisted today` : 'No urges logged today'}
            </T>
          </Stack>
          <ScoreRing value={progress?.recoveryScore ?? 1} size={112} label="30-day" />
        </Row>
      </Card>

      {mapping && !mapping.complete ? (
        <Card tone="accent">
          <T v="heading">Trigger mapping · day {mapping.daysElapsed + 1} of {MAPPING_DAYS}</T>
          <T v="dim">Log every urge this week — when, where, how you felt. Your insights unlock on day {MAPPING_DAYS + 1}.</T>
          <Bar value={(mapping.daysElapsed + 1) / (MAPPING_DAYS + 1)} />
        </Card>
      ) : null}

      <Stack gap={space.sm}>
        <Button label="Log an urge" onPress={() => router.push({ pathname: '/log-urge', params: { habitId: primary.id } })} />
        <Button kind="secondary" label={taper ? 'I went over my plan' : 'I slipped'} onPress={() => router.push({ pathname: '/slip', params: { habitId: primary.id } })} />
      </Stack>

      {nowPlan ? (
        <Card>
          <T v="label">Your plan</T>
          {isLockedText(nowPlan.triggerText) ? (
            <T v="dim">{nowPlan.triggerText}</T>
          ) : (
            <T>
              <T style={{ color: colors.textDim }}>If </T>
              {nowPlan.triggerText}
              <T style={{ color: colors.textDim }}>, then I will </T>
              {nowPlan.actionText}.
            </T>
          )}
        </Card>
      ) : mapping?.complete ? (
        <Card>
          <T v="heading">Make your first if-then plan</T>
          <T v="dim">Your week of mapping is done. Turn your top trigger into a plan.</T>
          <Button kind="secondary" label="See my triggers" onPress={() => router.push('/insights')} />
        </Card>
      ) : null}

      {fact && primary ? <DailyFactCard habit={primary.key} fact={fact} /> : null}

      {unlock?.eligible && awareness.length > 0 ? (
        <Card tone="accent">
          <T v="heading">Ready for the next habit</T>
          <T v="dim">30 days at {Math.round((progress?.recoveryScore ?? 0) * 100)}%. You can add another habit to your program.</T>
          <Button kind="secondary" label="Choose next habit" onPress={() => router.push('/account/habits')} />
        </Card>
      ) : null}

      {!installHintDismissed ? <InstallCard compact onDismiss={() => usePrefs.getState().set({ installHintDismissed: true })} /> : null}

      {awareness.length > 0 ? (
        <Stack gap={space.sm}>
          <T v="label">Awareness mode — just log</T>
          {awareness.map((h) => (
            <Card key={h.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T>
                {HABITS[h.key].emoji} {habitName(h)}
                {h.mode === 'maintenance' ? <T v="small"> · maintaining</T> : null}
              </T>
              <Button kind="ghost" label="Log" onPress={() => router.push({ pathname: '/log-urge', params: { habitId: h.id } })} style={{ minHeight: 40 }} />
            </Card>
          ))}
        </Stack>
      ) : null}
    </Screen>
  );
}
