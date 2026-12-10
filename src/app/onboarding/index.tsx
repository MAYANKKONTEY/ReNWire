import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { StepHeader } from '@/components/StepHeader';
import { Button, Chip, Field, Row, Screen, T } from '@/components/ui';
import { HABIT_KEYS, HABITS } from '@/domain/habits';
import { draftLabel, useOnboarding } from '@/store/onboarding';
import { space } from '@/theme';

/** Step 1: multi-select habits (+ custom). */
export default function SelectHabits() {
  const { order, drafts, toggleHabit, addCustom, removeHabit } = useOnboarding();
  const [custom, setCustom] = useState('');

  return (
    <Screen
      footer={
        <>
          <Button
            label={order.length ? `Continue with ${order.length}` : 'Pick at least one'}
            disabled={order.length === 0}
            onPress={() => router.push({ pathname: '/onboarding/details', params: { i: '0' } })}
          />
          <Button kind="ghost" label="I’m only here to support someone" onPress={() => router.push('/partner/supporting')} />
        </>
      }>
      <StepHeader step={1} of={5} title="What do you want to change?" subtitle="Pick everything that applies. You’ll focus on one at a time." back={false} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {HABIT_KEYS.filter((k) => k !== 'custom').map((k) => (
          <Chip key={k} emoji={HABITS[k].emoji} label={HABITS[k].label} selected={!!drafts[k]} onPress={() => toggleHabit(k as Exclude<typeof k, 'custom'>)} />
        ))}
        {order
          .filter((k) => drafts[k].key === 'custom')
          .map((k) => (
            <Chip key={k} emoji="✳️" label={`${draftLabel(drafts[k])}  ✕`} selected onPress={() => removeHabit(k)} />
          ))}
      </View>
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field label="Something else" placeholder="e.g. nail biting, gambling" value={custom} onChangeText={setCustom} maxLength={60} onSubmitEditing={() => (addCustom(custom), setCustom(''))} />
        </View>
        <Button kind="secondary" label="Add" disabled={!custom.trim()} onPress={() => (addCustom(custom), setCustom(''))} />
      </Row>
      <T v="small">Your answers stay private. Custom habit names are encrypted on your device.</T>
    </Screen>
  );
}
