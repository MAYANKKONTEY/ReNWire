import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Mascot } from '@/components/Mascot';
import { Button, Card, ErrorText, Screen, Stack, T } from '@/components/ui';
import { InstallCard } from '@/components/WebApp';
import { useSession } from '@/store/session';
import { colors, space } from '@/theme';

export default function Welcome() {
  const continuePrivately = useSession((s) => s.continuePrivately);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen
      footer={
        <>
          <ErrorText error={error} />
          <Button
            label="Start privately — no email"
            loading={busy}
            accessibilityHint="Creates an anonymous account on this device"
            onPress={async () => {
              setBusy(true);
              setError(null);
              try {
                await continuePrivately();
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Could not start. Try again.');
              } finally {
                setBusy(false);
              }
            }}
          />
          <Button kind="secondary" label="Use email (sync across devices)" onPress={() => router.push('/email')} />
        </>
      }>
      <View style={{ marginTop: space.xl, gap: space.sm }}>
        <Mascot mood="wave" size={112} style={{ alignSelf: 'flex-start', marginLeft: -space.sm }} />
        <T v="label" style={{ color: colors.accent }}>
          ReNWire
        </T>
        <T v="display">Rewire one habit at a time.</T>
        <T v="dim">No willpower contests. No shame. No streak that resets to zero.</T>
      </View>
      <Stack gap={space.sm}>
        {[
          ['Map', 'Spend a week noticing when urges hit.'],
          ['Plan', 'Turn each trigger into an “if… then I will…” plan.'],
          ['Surf', 'Ride out urges with a short SOS breathing flow.'],
          ['Grow', 'Track a 30-day recovery score that a slip can’t erase.'],
        ].map(([title, body]) => (
          <Card key={title} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
            <T v="heading" style={{ width: 48, color: colors.accent }}>
              {title}
            </T>
            <T v="dim" style={{ flex: 1 }}>
              {body}
            </T>
          </Card>
        ))}
      </Stack>
      <InstallCard compact />
      <T v="small">
        Your notes and plans are encrypted on your device before they’re stored. You can export or delete everything at any time.
      </T>
    </Screen>
  );
}
