import { StyleSheet, View } from 'react-native';

import type { DayCell } from '@/domain/progress';
import { colors } from '@/theme';

/** Last 30 days as dots: green clean, muted slip, faint untracked. No red — a slip isn't a failure. */
export function Calendar30({ cells }: { cells: DayCell[] }) {
  const clean = cells.filter((c) => c.status === 'clean').length;
  const slip = cells.filter((c) => c.status === 'slip').length;
  return (
    <View style={styles.grid} accessibilityRole="image" accessibilityLabel={`Last 30 days: ${clean} clean days, ${slip} slip days`}>
      {cells.map((c) => (
        <View
          key={c.day}
          style={[
            styles.dot,
            c.status === 'clean' && { backgroundColor: colors.clean, borderColor: colors.accent },
            c.status === 'slip' && { backgroundColor: colors.slip, borderColor: colors.textFaint },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dot: { width: 22, height: 22, borderRadius: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
