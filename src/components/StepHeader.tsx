import { router } from 'expo-router';
import { View } from 'react-native';

import { goBack } from '@/lib/nav';
import { colors, space } from '@/theme';
import { Bar, Button, Row, T } from './ui';

export function StepHeader({ step, of, title, subtitle, back = true }: { step: number; of: number; title: string; subtitle?: string; back?: boolean }) {
  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        {back && router.canGoBack() ? (
          <Button kind="ghost" label="‹ Back" onPress={() => goBack()} style={{ paddingHorizontal: 0, minHeight: 44 }} />
        ) : (
          <View />
        )}
        <T v="small">
          Step {step} of {of}
        </T>
      </Row>
      <Bar value={step / of} color={colors.accent} height={4} />
      <T v="title">{title}</T>
      {subtitle ? <T v="dim">{subtitle}</T> : null}
    </View>
  );
}
