import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Bar, Button, Card, Divider, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { HABITS } from '@/domain/habits';
import { goBack } from '@/lib/nav';
import { useData } from '@/store/data';
import { habitName } from '@/store/hooks';
import { colors, space } from '@/theme';

/** Per-habit friction checklist: make the habit harder to reach. */
export default function Friction() {
  const { habitId } = useLocalSearchParams<{ habitId: string }>();
  const habit = useData((s) => s.habits.find((h) => h.id === habitId));
  const friction = useData((s) => s.friction);
  const items = useMemo(() => friction.filter((f) => f.habitId === habitId), [friction, habitId]);
  const { toggleFriction, addFriction, removeFriction } = useData.getState();
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!habit) return null;
  const templates = new Map(HABITS[habit.key].friction.map((f) => [f.key, f.label]));
  const done = items.filter((i) => i.completedAt).length;

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">Friction</T>
        <Button kind="ghost" label="Done" onPress={() => goBack()} style={{ minHeight: 40 }} />
      </Row>
      <T v="dim">
        {HABITS[habit.key].emoji} {habitName(habit)} — every step between you and the habit buys time for the urge to pass.
      </T>
      <Bar value={items.length ? done / items.length : 0} />
      <T v="small">
        {done} of {items.length} done
      </T>

      <Card style={{ paddingVertical: space.sm }}>
        {items.map((item, i) => {
          const text = item.customLabel ?? templates.get(item.itemKey) ?? item.itemKey;
          const checked = !!item.completedAt;
          return (
            <View key={item.id}>
              {i > 0 ? <Divider /> : null}
              <Row style={{ minHeight: 52 }}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={text}
                  onPress={() => toggleFriction(item).catch((e) => setError(e.message))}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, flex: 1, paddingVertical: space.sm }}>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 7,
                      borderWidth: 1.5,
                      borderColor: checked ? colors.accent : colors.textFaint,
                      backgroundColor: checked ? colors.accent : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    {checked ? <Icon name="check" size={16} color={colors.accentInk} /> : null}
                  </View>
                  <T style={[{ flex: 1 }, checked && { color: colors.textDim, textDecorationLine: 'line-through' }]}>{text}</T>
                </Pressable>
                {item.customLabel ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${text}`} onPress={() => removeFriction(item.id).catch((e) => setError(e.message))} hitSlop={10}>
                    <Icon name="close" size={18} color={colors.textFaint} />
                  </Pressable>
                ) : null}
              </Row>
            </View>
          );
        })}
      </Card>

      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field label="Add your own step" value={label} onChangeText={setLabel} maxLength={120} />
        </View>
        <Button
          kind="secondary"
          label="Add"
          disabled={!label.trim()}
          onPress={() =>
            addFriction(habit.id, label)
              .then(() => setLabel(''))
              .catch((e) => setError(e.message))
          }
        />
      </Row>
      <ErrorText error={error} />
    </Screen>
  );
}
