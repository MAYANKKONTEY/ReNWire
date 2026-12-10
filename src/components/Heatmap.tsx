import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** 7 × 24 time-of-day heatmap. Rows: weekdays (Mon first), columns: hours. */
export function Heatmap({ data, max }: { data: number[][]; max: number }) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const peak = findPeak(data);
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={
        max === 0 ? 'No urges logged yet' : `Urge heatmap. Busiest time: ${DAY_NAMES[peak.day]} around ${peak.hour}:00 with ${peak.count} urges.`
      }>
      {order.map((d) => (
        <View key={d} style={styles.row}>
          <Text style={styles.dayLabel}>{DAYS[d]}</Text>
          {data[d].map((v, h) => (
            <View
              key={h}
              style={[
                styles.cell,
                { backgroundColor: v === 0 ? colors.surface2 : `rgba(124, 227, 198, ${0.2 + 0.8 * (v / Math.max(1, max))})` },
              ]}
            />
          ))}
        </View>
      ))}
      <View style={styles.row}>
        <Text style={styles.dayLabel} />
        {[0, 6, 12, 18].map((h) => (
          <Text key={h} style={[styles.hourLabel, { left: `${(h / 24) * 100}%` }]}>
            {h === 0 ? '12a' : h === 12 ? '12p' : h < 12 ? `${h}a` : `${h - 12}p`}
          </Text>
        ))}
      </View>
    </View>
  );
}

function findPeak(data: number[][]) {
  let best = { day: 0, hour: 0, count: 0 };
  data.forEach((row, day) => row.forEach((count, hour) => count > best.count && (best = { day, hour, count })));
  return best;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 2, position: 'relative', minHeight: 14 },
  dayLabel: { width: 14, color: colors.textFaint, fontSize: 10 },
  cell: { flex: 1, aspectRatio: 1, borderRadius: 2, maxHeight: 18 },
  hourLabel: { position: 'absolute', marginLeft: 16, color: colors.textFaint, fontSize: 10 },
});
