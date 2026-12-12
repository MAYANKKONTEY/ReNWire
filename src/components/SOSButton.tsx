import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePrefs } from '@/store/prefs';
import { colors } from '@/theme';
import { tap } from './ui';

/** Always-visible, one-tap entry to urge surfing. Sits above the tab bar. */
export function SOSButton({ bottomOffset = 64 }: { bottomOffset?: number }) {
  const insets = useSafeAreaInsets();
  const minutes = usePrefs((s) => s.sosMinutes);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`SOS: start a ${minutes} minute urge surfing session`}
      onPress={() => {
        tap('medium');
        router.push('/sos');
      }}
      hitSlop={8}
      style={({ pressed }) => [styles.btn, { bottom: insets.bottom + bottomOffset, opacity: pressed ? 0.85 : 1 }]}>
      <Text style={styles.text}>SOS</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    position: 'absolute',
    right: 20,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.sos,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.sos,
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  text: { color: colors.sosInk, fontWeight: '800', fontSize: 16, letterSpacing: 1 },
});
