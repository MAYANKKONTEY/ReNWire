import type { ReactNode } from 'react';
import { View } from 'react-native';

import { space } from '@/theme';
import { Mascot, type MascotMood } from './Mascot';
import { T } from './ui';

/** Friendly empty/zero state: Wren + a short title, body and optional action. */
export function EmptyState({ mood = 'think', title, body, children }: { mood?: MascotMood; title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.md }}>
      <Mascot mood={mood} size={96} />
      <T v="heading" center>
        {title}
      </T>
      {body ? (
        <T v="dim" center>
          {body}
        </T>
      ) : null}
      {children}
    </View>
  );
}
