import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, font } from '@/theme';

export function ScoreRing({ value, size = 160, label = 'Recovery score' }: { value: number; size?: number; label?: string }) {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value));
  const color = pct >= 0.8 ? colors.accent : pct >= 0.5 ? colors.warn : colors.danger;
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel={`${label} ${Math.round(pct * 100)} percent`}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surface2} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={[styles.value, { fontSize: size * (pct >= 0.995 ? 0.21 : 0.25) }]}>{Math.round(pct * 100)}%</Text>
        <Text style={styles.label}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  value: { color: colors.text, fontFamily: font.pixel, fontWeight: 'normal', fontVariant: ['tabular-nums'] },
  label: { color: colors.textDim, fontSize: 12, marginTop: 2 },
});
