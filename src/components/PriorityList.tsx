import { Pressable, StyleSheet, View } from 'react-native';

import type { PriorityResult } from '@/domain/priority';
import { colors, radius, space } from '@/theme';
import { Bar, Row, T, tap } from './ui';

/**
 * Ranked habits with score bars. Tapping a row selects it as primary (override).
 * `primaryId` is the effective primary (engine's pick unless overridden).
 */
export function PriorityList({
  results,
  label,
  primaryId,
  onSelect,
}: {
  results: PriorityResult[];
  label: (id: string) => string;
  primaryId: string | null;
  onSelect?: (id: string) => void;
}) {
  return (
    <View style={{ gap: space.sm }} accessibilityRole="radiogroup" accessibilityLabel="Habit priority ranking">
      {results.map((r) => {
        const isPrimary = r.id === primaryId;
        return (
          <Pressable
            key={r.id}
            disabled={!onSelect}
            accessibilityRole="radio"
            accessibilityState={{ selected: isPrimary }}
            accessibilityLabel={`${label(r.id)}, rank ${r.rank}, score ${Math.round(r.score * 100)}${isPrimary ? ', primary habit' : ''}`}
            onPress={() => {
              tap();
              onSelect?.(r.id);
            }}
            style={[styles.row, isPrimary && styles.primary]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row gap={space.sm} style={{ flex: 1 }}>
                <T v="heading" style={{ color: colors.textFaint, width: 22 }}>
                  {r.rank}
                </T>
                <T v="heading" style={{ flex: 1 }} numberOfLines={1}>
                  {label(r.id)}
                </T>
              </Row>
              <T v="small" style={isPrimary ? { color: colors.accent, fontWeight: '600' } : undefined}>
                {isPrimary ? 'PRIMARY' : 'Awareness'} · {Math.round(r.score * 100)}
              </T>
            </Row>
            <Bar value={r.score} color={isPrimary ? colors.accent : colors.textFaint} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: space.sm },
  primary: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
});
