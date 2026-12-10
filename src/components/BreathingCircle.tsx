import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { BREATH, type BreathPattern, type BreathPhase, phaseSeconds } from '@/domain/sos';
import { usePrefs } from '@/store/prefs';
import { colors } from '@/theme';
import { Mascot } from './Mascot';

const LABEL: Record<BreathPhase, string> = { inhale: 'Breathe in', hold: 'Hold', exhale: 'Breathe out', rest: 'Hold' };

/**
 * Scales with the breath cycle (4-2-6 by default). Driven by `phase` (derived from
 * the wall clock in the parent) so it re-syncs after backgrounding.
 */
export function BreathingCircle({
  phase,
  secondsLeft,
  size = 220,
  pattern = BREATH,
}: {
  phase: BreathPhase;
  secondsLeft: number;
  size?: number;
  pattern?: BreathPattern;
}) {
  const showMascot = usePrefs((s) => s.showMascot);
  const [scale] = useState(() => new Animated.Value(0.6));
  const reduceMotion = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => (reduceMotion.current = v))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (reduceMotion.current) {
      scale.setValue(phase === 'exhale' || phase === 'rest' ? 0.6 : 1);
      return;
    }
    const to = phase === 'inhale' || phase === 'hold' ? 1 : 0.6;
    const duration = phaseSeconds(phase, pattern) * 1000;
    const anim = Animated.timing(scale, {
      toValue: to,
      duration: Math.max(200, Math.min(duration, secondsLeft * 1000)),
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
    // Re-run only when the phase changes; secondsLeft is just the initial duration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <View style={[styles.wrap, { width: size, height: size }]} accessibilityLiveRegion="polite" accessibilityLabel={`${LABEL[phase]}, ${secondsLeft}`}>
      <Animated.View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, transform: [{ scale }] },
        ]}
      />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.center}>
          {showMascot ? <Mascot mood="calm" size={size * 0.34} animate={false} /> : null}
          <Text style={styles.phase}>{LABEL[phase]}</Text>
          <Text style={styles.count}>{secondsLeft}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  circle: { backgroundColor: colors.accentSoft, borderWidth: 2, borderColor: colors.accent },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  phase: { color: colors.text, fontSize: 20, fontWeight: '600' },
  count: { color: colors.textDim, fontSize: 15, marginTop: 4, fontVariant: ['tabular-nums'] },
});
