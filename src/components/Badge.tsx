import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import type { Milestone, MilestoneIcon } from '@/domain/milestones';
import { colors } from '@/theme';

const GOLD = '#FFD166';

/** Illustrated milestone medal. Unearned badges are grey with a progress ring. */
export function Badge({ m, size = 64 }: { m: Milestone; size?: number }) {
  const r = 28;
  const circ = 2 * Math.PI * r;
  const fg = m.earned ? '#14161A' : colors.textFaint;
  return (
    <View
      style={[styles.wrap, { width: size + 20 }]}
      accessibilityRole="image"
      accessibilityLabel={`${m.title}: ${m.earned ? 'earned' : `${Math.round(m.progress * 100)} percent, ${m.hint}`}`}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {m.earned ? (
          <G>
            {/* ribbon */}
            <Path d="M22 44 L16 62 L24 57 L28 63 L32 46 Z" fill={colors.accent} opacity={0.85} />
            <Path d="M42 44 L48 62 L40 57 L36 63 L32 46 Z" fill={colors.accent} opacity={0.85} />
            <Circle cx={32} cy={30} r={r} fill={GOLD} />
            <Circle cx={32} cy={30} r={r - 4} fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={2} />
          </G>
        ) : (
          <G>
            <Circle cx={32} cy={30} r={r} fill={colors.surface2} />
            <Circle
              cx={32}
              cy={30}
              r={r}
              fill="none"
              stroke={colors.accent}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={`${circ * m.progress} ${circ}`}
              transform="rotate(-90 32 30)"
              opacity={m.progress > 0 ? 1 : 0}
            />
          </G>
        )}
        <G transform="translate(20 18)">
          <Glyph icon={m.icon} color={fg} />
        </G>
      </Svg>
      <Text style={[styles.title, !m.earned && { color: colors.textFaint }]} numberOfLines={2}>
        {m.title}
      </Text>
    </View>
  );
}

/** 24×24 glyphs. */
function Glyph({ icon, color }: { icon: MilestoneIcon; color: string }) {
  const stroke = { stroke: color, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  switch (icon) {
    case 'sprout':
      return (
        <G {...stroke}>
          <Path d="M12 22 V11" />
          <Path d="M12 13 C6 13 4 9 4 5 C9 5 12 8 12 13 Z" fill={color} fillOpacity={0.25} />
          <Path d="M12 11 C12 6 15 3 20 3 C20 8 17 11 12 11 Z" fill={color} fillOpacity={0.25} />
        </G>
      );
    case 'star':
      return <Path d="M12 2.5 l2.9 6 6.6.9 -4.8 4.6 1.2 6.5 -5.9 -3.1 -5.9 3.1 1.2 -6.5 -4.8 -4.6 6.6 -.9 z" {...stroke} fill={color} fillOpacity={0.25} />;
    case 'trophy':
      return (
        <G {...stroke}>
          <Path d="M7 3 h10 v5 a5 5 0 0 1 -10 0 z" fill={color} fillOpacity={0.25} />
          <Path d="M7 5 H3 v1 a4 4 0 0 0 4 4 M17 5 h4 v1 a4 4 0 0 1 -4 4" />
          <Path d="M12 13 v4 M8 21 h8 M9 17 h6 v4 H9 z" />
        </G>
      );
    case 'wave':
      return (
        <G {...stroke}>
          <Path d="M2 15 c3 -6 7 -9 11 -7 c-3 1 -3 5 0 6 c3 1 6 -1 9 -4" />
          <Path d="M2 20 c3 -2 5 -2 8 0 s5 2 8 0 3 -2 4 -1" />
        </G>
      );
    case 'shield':
      return (
        <G {...stroke}>
          <Path d="M12 2.5 L20 6 V12 C20 17 16 20.5 12 21.5 C8 20.5 4 17 4 12 V6 Z" fill={color} fillOpacity={0.25} />
          <Path d="M8.5 12 l2.5 2.5 4.5 -5" />
        </G>
      );
    case 'map':
      return (
        <G {...stroke}>
          <Path d="M3 6 L9 3 L15 6 L21 3 V18 L15 21 L9 18 L3 21 Z" fill={color} fillOpacity={0.15} />
          <Path d="M9 3 V18 M15 6 V21" />
        </G>
      );
    case 'compass':
      return (
        <G {...stroke}>
          <Circle cx={12} cy={12} r={9.5} />
          <Path d="M15.5 8.5 L13.5 13.5 L8.5 15.5 L10.5 10.5 Z" fill={color} fillOpacity={0.35} />
        </G>
      );
  }
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 4 },
  title: { color: colors.text, fontSize: 12, textAlign: 'center', fontWeight: '500' },
});
