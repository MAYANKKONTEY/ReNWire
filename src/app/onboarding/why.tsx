import { router } from 'expo-router';

import { StepHeader } from '@/components/StepHeader';
import { Button, Field, Screen, T } from '@/components/ui';
import { useOnboarding } from '@/store/onboarding';

export default function Why() {
  const { whyNote, displayName, set } = useOnboarding();
  return (
    <Screen
      footer={
        <Button
          label={whyNote.trim() ? 'See my plan' : 'Skip for now'}
          kind={whyNote.trim() ? 'primary' : 'secondary'}
          onPress={() => router.push('/onboarding/priority')}
        />
      }>
      <StepHeader
        step={4}
        of={5}
        title="Why are you doing this?"
        subtitle="Write it to yourself. You’ll see it during SOS, when it matters most. Optional — you can add or change it later in Settings."
      />
      <Field
        label="My reason"
        multiline
        value={whyNote}
        onChangeText={(v) => set({ whyNote: v })}
        maxLength={1500}
        placeholder="e.g. I want to be present with my kids in the evenings, and wake up proud of myself."
      />
      <Field
        label="Name (optional)"
        value={displayName}
        onChangeText={(v) => set({ displayName: v })}
        maxLength={40}
        hint="Only shown to an accountability partner you invite."
      />
      <T v="small">🔒 Encrypted on this device before it’s saved.</T>
    </Screen>
  );
}
