import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Bar, Button, Card, Row, Screen, Stack, T } from '@/components/ui';
import { HABITS } from '@/domain/habits';
import { isLockedText } from '@/lib/keyStore';
import { notificationsSupported } from '@/lib/notifications';
import type { Plan } from '@/lib/types';
import { useData } from '@/store/data';
import { habitName } from '@/store/hooks';
import { colors, space } from '@/theme';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function PlanTab() {
  const habits = useData((s) => s.habits);
  const plans = useData((s) => s.plans);
  const friction = useData((s) => s.friction);
  const ordered = [...habits].sort((a, b) => (a.mode === 'primary' ? -1 : b.mode === 'primary' ? 1 : 0));

  return (
    <Screen edges={['top']} contentStyle={{ paddingBottom: 120 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">Plan</T>
        <Button kind="secondary" label="+ If-then" onPress={() => router.push('/plan-editor')} style={{ minHeight: 40 }} />
      </Row>
      <T v="dim">Decide now, so you don’t have to decide in the moment.</T>
      {!notificationsSupported ? <T v="small">Reminders before risky times work in the iOS and Android apps, not on the web.</T> : null}

      {ordered.map((h) => {
        const mine = plans.filter((p) => p.habitId === h.id);
        const items = friction.filter((f) => f.habitId === h.id);
        const done = items.filter((f) => f.completedAt).length;
        if (h.mode !== 'primary' && mine.length === 0 && done === 0) return null;
        return (
          <Stack key={h.id} gap={space.sm}>
            <T v="label">
              {HABITS[h.key].emoji} {habitName(h)}
              {h.mode === 'primary' ? ' · primary' : ''}
            </T>
            {mine.length === 0 ? (
              <Card>
                <EmptyState mood="think" title="No if-then plans yet" body="Pick one trigger and decide what you’ll do instead.">
                  <Button kind="secondary" label="Write one" onPress={() => router.push({ pathname: '/plan-editor', params: { habitId: h.id } })} />
                </EmptyState>
              </Card>
            ) : (
              mine.map((p) => <PlanCard key={p.id} plan={p} />)
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={`Friction checklist, ${done} of ${items.length} done`} onPress={() => router.push({ pathname: '/friction', params: { habitId: h.id } })}>
              <Card>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T v="heading">Friction checklist</T>
                  <T v="small">
                    {done}/{items.length} ›
                  </T>
                </Row>
                <Bar value={items.length ? done / items.length : 0} />
                <T v="small">Make the habit harder to reach: blockers, limits, removing triggers.</T>
              </Card>
            </Pressable>
          </Stack>
        );
      })}
      <T v="small">Awareness-mode habits show up here once you add a plan or friction step.</T>
    </Screen>
  );
}

function PlanCard({ plan }: { plan: Plan }) {
  const locked = isLockedText(plan.triggerText);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Edit plan" onPress={() => router.push({ pathname: '/plan-editor', params: { id: plan.id } })}>
      <Card style={!plan.active ? { opacity: 0.5 } : undefined}>
        {locked ? (
          <T v="dim">{plan.triggerText}</T>
        ) : (
          <T>
            <T style={{ color: colors.textDim }}>If </T>
            {plan.triggerText}
            <T style={{ color: colors.textDim }}>, then I will </T>
            {plan.actionText}.
          </T>
        )}
        <View style={{ flexDirection: 'row', gap: space.md, flexWrap: 'wrap' }}>
          {plan.riskWindowStart ? (
            <T v="small">
              ⏰ {plan.riskWindowStart} · {plan.riskDays.length === 7 ? 'every day' : plan.riskDays.map((d) => DAY[d]).join(' ')}
              {plan.notify ? ' · reminder on' : ''}
            </T>
          ) : null}
          {plan.timesUsed > 0 ? <T v="small">Used {plan.timesUsed}×</T> : null}
          {!plan.active ? <T v="small">Paused</T> : null}
        </View>
      </Card>
    </Pressable>
  );
}
