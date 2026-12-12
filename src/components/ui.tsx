/**
 * Minimal UI kit. Every interactive element has an accessibility role/label and
 * a ≥48pt hit target (buttons 56, chips 48).
 */
import * as Haptics from 'expo-haptics';
import { createContext, type ReactNode, useContext } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { usePrefs } from '@/store/prefs';
import { colors, MAX_WIDTH, radius, space, type } from '@/theme';

export function tap(style: 'light' | 'medium' = 'light') {
  if (Platform.OS === 'web' || !usePrefs.getState().haptics) return;
  Haptics.impactAsync(style === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
/** Extra bottom space for scroll content (the tabs layout sets it for the SOS button). */
export const BottomSpaceContext = createContext(0);

export function Screen({
  children,
  scroll = true,
  edges = ['top', 'bottom'],
  footer,
  contentStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const bottomSpace = useContext(BottomSpaceContext);
  const inner = <View style={[styles.content, bottomSpace ? { paddingBottom: bottomSpace } : null, contentStyle]}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, { flex: 1 }]}>{inner}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Row({ children, gap = space.sm, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Stack({ children, gap = space.md, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

export function Card({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'warn' | 'danger' | 'accent' }) {
  const toneStyle =
    tone === 'warn'
      ? { backgroundColor: colors.warnSoft, borderColor: colors.warn }
      : tone === 'danger'
        ? { backgroundColor: colors.dangerSoft, borderColor: colors.danger }
        : tone === 'accent'
          ? { backgroundColor: colors.accentSoft, borderColor: colors.accent }
          : null;
  return <View style={[styles.card, toneStyle, style]}>{children}</View>;
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------
type Variant = keyof typeof type;
export function T({
  children,
  v = 'body',
  style,
  center,
  numberOfLines,
  selectable,
  live,
}: {
  children: ReactNode;
  v?: Variant;
  style?: StyleProp<TextStyle>;
  center?: boolean;
  numberOfLines?: number;
  selectable?: boolean;
  /** Announce changes to screen readers (status messages like "Copied."). */
  live?: boolean;
}) {
  return (
    <Text
      style={[type[v], center && { textAlign: 'center' }, style]}
      numberOfLines={numberOfLines}
      selectable={selectable}
      accessibilityLiveRegion={live ? 'polite' : undefined}
      accessibilityRole={v === 'display' || v === 'title' ? 'header' : undefined}>
      {children}
    </Text>
  );
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------
export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  style,
  accessibilityHint,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  /** `link`: blue text, no background, for "Learn more ›"-style navigation. */
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'sos' | 'link';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  /** Spoken label when the visible one is shortened. Defaults to `label`. */
  accessibilityLabel?: string;
}) {
  const bg =
    kind === 'primary' ? colors.accent : kind === 'sos' ? colors.sos : kind === 'danger' ? colors.dangerSoft : kind === 'secondary' ? colors.surface2 : 'transparent';
  const fg = kind === 'primary' ? colors.accentInk : kind === 'sos' ? colors.sosInk : kind === 'danger' ? colors.danger : kind === 'ghost' ? colors.textDim : kind === 'link' ? colors.info : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
        kind === 'secondary' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
        kind === 'link' && styles.link,
        style,
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }, kind === 'link' && { textAlign: 'left' }]}>{label}</Text>}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  emoji,
  disabled,
  asButton,
  accessibilityLabel,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  emoji?: string;
  disabled?: boolean;
  /** An action chip (e.g. quick log) rather than a selectable option. */
  asButton?: boolean;
  accessibilityLabel?: string;
  /** Layout overrides, e.g. `{ flex: 1 }` for a row of equal-width chips. */
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole={asButton ? 'button' : 'checkbox'}
      accessibilityState={asButton ? { disabled: !!disabled } : { checked: !!selected, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.chip,
        selected && { backgroundColor: colors.accentSoft, borderColor: colors.accent },
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}>
      <Text style={[styles.chipText, selected && { color: colors.accent }]}>
        {emoji ? `${emoji}  ` : ''}
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipGroup<K extends string>({
  options,
  value,
  onChange,
  multi = false,
}: {
  options: readonly { key: K; label: string; emoji?: string }[];
  value: K | K[] | null;
  onChange: (v: K | K[] | null) => void;
  multi?: boolean;
}) {
  const selected = (k: K) => (Array.isArray(value) ? value.includes(k) : value === k);
  return (
    <View style={styles.wrap}>
      {options.map((o) => (
        <Chip
          key={o.key}
          label={o.label}
          emoji={o.emoji}
          selected={selected(o.key)}
          onPress={() => {
            if (multi) {
              const arr = Array.isArray(value) ? value : [];
              onChange(arr.includes(o.key) ? arr.filter((x) => x !== o.key) : [...arr, o.key]);
            } else {
              onChange(value === o.key ? null : o.key);
            }
          }}
        />
      ))}
    </View>
  );
}

/** Discrete 1..max selector (harm 1-5, intensity 1-10). */
export function Scale({
  value,
  onChange,
  max = 5,
  min = 1,
  lowLabel,
  highLabel,
  label,
}: {
  value: number | null;
  onChange: (v: number) => void;
  max?: number;
  min?: number;
  lowLabel?: string;
  highLabel?: string;
  label: string;
}) {
  const items = Array.from({ length: max - min + 1 }, (_, i) => i + min);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      <View style={styles.scaleRow}>
        {items.map((n) => {
          const on = value === n;
          return (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${label}: ${n} of ${max}`}
              onPress={() => {
                tap();
                onChange(n);
              }}
              style={[styles.scaleItem, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
              <Text style={[styles.scaleText, on && { color: colors.accentInk }]}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
      {(lowLabel || highLabel) && (
        <Row style={{ justifyContent: 'space-between', marginTop: space.xs }}>
          <T v="small">{lowLabel}</T>
          <T v="small">{highLabel}</T>
        </Row>
      )}
    </View>
  );
}

export function Field({ label, hint, style, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <T v="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textFaint}
        selectionColor={colors.accent}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 100, textAlignVertical: 'top' }, style]}
      />
      {hint ? <T v="small">{hint}</T> : null}
    </View>
  );
}

export function ToggleRow({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Row style={styles.listRow} gap={space.md}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {hint ? <T v="small">{hint}</T> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.accent, false: colors.border }}
        thumbColor={Platform.OS === 'android' ? colors.text : undefined}
      />
    </Row>
  );
}

export function ListItem({ label, hint, onPress, right, danger }: { label: string; hint?: string; onPress?: () => void; right?: ReactNode; danger?: boolean }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, { opacity: pressed && onPress ? 0.7 : 1 }]}>
      <View style={{ flex: 1 }}>
        <T style={danger && { color: colors.danger }}>{label}</T>
        {hint ? <T v="small">{hint}</T> : null}
      </View>
      {right ?? (onPress ? <Text style={{ color: colors.textFaint, fontSize: 18 }}>›</Text> : null)}
    </Pressable>
  );
}

export function Bar({ value, color = colors.accent, height = 6 }: { value: number; color?: string; height?: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View
      style={{ height, borderRadius: height, backgroundColor: colors.surface2, overflow: 'hidden' }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={{ width: `${pct}%`, height, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />;
}

export function ErrorText({ error }: { error: string | null | undefined }) {
  if (!error) return null;
  return (
    <T v="small" style={{ color: colors.danger }}>
      {error}
    </T>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { width: '100%', maxWidth: MAX_WIDTH, padding: space.xl, gap: space.lg },
  footer: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: space.xl, paddingBottom: space.lg, paddingTop: space.sm, gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, gap: space.sm },
  button: { minHeight: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  buttonText: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  link: { minHeight: 48, paddingHorizontal: 0, alignItems: 'flex-start' },
  chip: { minHeight: 48, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  chipText: { color: colors.text, fontSize: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  scaleRow: { flexDirection: 'row', gap: 6 },
  scaleItem: { flex: 1, minHeight: 52, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  scaleText: { color: colors.text, fontSize: 18, fontWeight: '600' },
  input: { backgroundColor: colors.surface, color: colors.text, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.lg, paddingVertical: 15, fontSize: 17 },
  listRow: { minHeight: 56, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center' },
});
