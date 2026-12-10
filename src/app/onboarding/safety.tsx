import { router } from 'expo-router';
import { Linking } from 'react-native';

import { StepHeader } from '@/components/StepHeader';
import { Button, Card, Screen, Stack, T, ToggleRow } from '@/components/ui';
import { HABITS } from '@/domain/habits';
import { SAFETY_COPY } from '@/domain/safety';
import { draftLabel, safetyOf, useOnboarding } from '@/store/onboarding';
import { space } from '@/theme';

/**
 * Blocking medical-safety screen. Blocked habits are forced into "taper with
 * doctor" mode (also enforced by a CHECK constraint in the database).
 */
export default function Safety() {
  const { order, drafts, medicalAck, set } = useOnboarding();
  const blocked = order.filter((k) => safetyOf(drafts[k]).level === 'block');
  const warned = order.filter((k) => safetyOf(drafts[k]).level === 'warn');

  return (
    <Screen
      footer={
        <>
          <Button label="Continue" disabled={blocked.length > 0 && !medicalAck} onPress={() => router.push('/onboarding/why')} />
          {blocked.length > 0 ? (
            <Button kind="ghost" label="Remove these habits instead" onPress={() => router.replace('/onboarding')} />
          ) : null}
        </>
      }>
      <StepHeader step={3} of={5} title={blocked.length ? SAFETY_COPY.title : 'A quick safety note'} />

      {blocked.length > 0 ? (
        <Card tone="danger">
          <T v="heading">{blocked.map((k) => `${HABITS[drafts[k].key].emoji} ${draftLabel(drafts[k])}`).join(', ')}</T>
          <T>{SAFETY_COPY.body}</T>
          <T v="dim">{SAFETY_COPY.plan}</T>
        </Card>
      ) : null}

      {warned.length > 0 ? (
        <Card tone="warn">
          <T v="heading">{warned.map((k) => draftLabel(drafts[k])).join(', ')}</T>
          <T v="dim">{SAFETY_COPY.warn}</T>
        </Card>
      ) : null}

      <Card>
        <T v="heading">In an emergency</T>
        <T v="dim">{SAFETY_COPY.emergency}</T>
        <Button kind="secondary" label="Find a helpline near you" onPress={() => Linking.openURL('https://findahelpline.com')} />
      </Card>

      {blocked.length > 0 ? (
        <Stack gap={space.sm}>
          <ToggleRow
            label="I’ll talk to a doctor and use Taper mode"
            hint="Required to continue. You can still log urges, use SOS and make plans."
            value={medicalAck}
            onChange={(v) => set({ medicalAck: v })}
          />
        </Stack>
      ) : null}
    </Screen>
  );
}
