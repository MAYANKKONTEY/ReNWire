import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { usePrefs } from '@/store/prefs';

/**
 * Wren — ReNWire's cartoon buddy (a small bird; "rewire" → "Wren").
 * Pure SVG so it stays sharp at any size and costs no image downloads.
 * Decorative: hidden from screen readers. Respects the "Show Wren" preference.
 */
export type MascotMood = 'happy' | 'wave' | 'cheer' | 'calm' | 'support' | 'sleepy' | 'proud' | 'think';

const C = {
  body: '#48CAE4',
  bodyDark: '#0096C7',
  belly: '#E7FBFF',
  eye: '#001233',
  beak: '#FFB86B',
  cheek: '#FF8FA3',
  heart: '#FF6B81',
  gold: '#FFD166',
  ink: '#9AA0AA',
};

export function Mascot({
  mood = 'happy',
  size = 120,
  animate = true,
  style,
}: {
  mood?: MascotMood;
  size?: number;
  animate?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const show = usePrefs((s) => s.showMascot);
  const [bob] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!show || !animate) return;
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!live || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(bob, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(bob, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ]),
        );
        loop.start();
      });
    return () => {
      live = false;
      loop?.stop();
    };
  }, [show, animate, bob]);

  if (!show) return null;

  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.03] });
  return (
    <View style={[{ width: size, height: size, alignSelf: 'center' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Animated.View style={{ transform: [{ translateY }] }}>
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Extras mood={mood} behind />
          {/* tail */}
          <Path d="M28 72 L9 60 Q12 70 8 78 Q18 80 30 82 Z" fill={C.bodyDark} />
          {/* feet */}
          <G stroke={C.beak} strokeWidth={3} strokeLinecap="round" fill="none">
            <Path d="M52 98 v8 M48 108 l4 -2 l4 2" />
            <Path d="M70 98 v8 M66 108 l4 -2 l4 2" />
          </G>
          <Wings mood={mood} />
          {/* body + belly */}
          <Ellipse cx={60} cy={66} rx={36} ry={34} fill={C.body} />
          <Ellipse cx={62} cy={77} rx={23} ry={19} fill={C.belly} />
          {/* head tuft */}
          <Path d="M58 33 Q55 22 64 20 Q59 27 63 32 Z" fill={C.bodyDark} />
          <Eyes mood={mood} />
          {/* cheeks */}
          <Circle cx={43} cy={67} r={4.5} fill={C.cheek} opacity={0.55} />
          <Circle cx={79} cy={67} r={4.5} fill={C.cheek} opacity={0.55} />
          {/* beak */}
          {mood === 'cheer' || mood === 'wave' ? (
            <Path d="M55 64 Q61 61 67 64 Q61 73 55 64 Z" fill={C.beak} />
          ) : (
            <Path d="M56 64 Q61 61.5 66 64 L61 70 Z" fill={C.beak} />
          )}
          <Extras mood={mood} />
        </Svg>
      </Animated.View>
    </View>
  );
}

function Eyes({ mood }: { mood: MascotMood }) {
  const L = { x: 49, y: 57 };
  const R = { x: 73, y: 57 };
  if (mood === 'cheer') {
    // ^ ^ happy-closed
    return (
      <G stroke={C.eye} strokeWidth={3} strokeLinecap="round" fill="none">
        <Path d={`M${L.x - 5} ${L.y + 2} Q${L.x} ${L.y - 5} ${L.x + 5} ${L.y + 2}`} />
        <Path d={`M${R.x - 5} ${R.y + 2} Q${R.x} ${R.y - 5} ${R.x + 5} ${R.y + 2}`} />
      </G>
    );
  }
  if (mood === 'calm' || mood === 'sleepy') {
    // closed: gentle downward curves (calm) or flat lines (sleepy)
    const d = (p: { x: number; y: number }) =>
      mood === 'calm' ? `M${p.x - 5} ${p.y} Q${p.x} ${p.y + 5} ${p.x + 5} ${p.y}` : `M${p.x - 5} ${p.y + 1} L${p.x + 5} ${p.y + 1}`;
    return (
      <G stroke={C.eye} strokeWidth={3} strokeLinecap="round" fill="none">
        <Path d={d(L)} />
        <Path d={d(R)} />
      </G>
    );
  }
  const look = mood === 'think' ? { dx: 1.5, dy: -2 } : { dx: 0, dy: 0 };
  const r = mood === 'support' ? 5 : 5.5;
  return (
    <G>
      {[L, R].map((p, i) => (
        <G key={i}>
          <Circle cx={p.x + look.dx} cy={p.y + look.dy} r={r} fill={C.eye} />
          <Circle cx={p.x + look.dx - 1.8} cy={p.y + look.dy - 2} r={1.8} fill="#fff" />
        </G>
      ))}
      {mood === 'support' ? (
        // soft, caring brows
        <G stroke={C.eye} strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.7}>
          <Path d={`M${L.x - 6} ${L.y - 9} Q${L.x} ${L.y - 11} ${L.x + 5} ${L.y - 8}`} />
          <Path d={`M${R.x - 5} ${R.y - 8} Q${R.x} ${R.y - 11} ${R.x + 6} ${R.y - 9}`} />
        </G>
      ) : null}
    </G>
  );
}

function Wings({ mood }: { mood: MascotMood }) {
  // Wings drawn behind the body; raised ones poke out above the shoulders.
  const down = { l: 'M30 62 Q14 76 28 92 Q36 84 34 66 Z', r: 'M90 62 Q106 76 92 92 Q84 84 86 66 Z' };
  const up = { l: 'M30 64 Q10 52 12 32 Q28 40 36 58 Z', r: 'M90 64 Q110 52 108 32 Q92 40 84 58 Z' };
  const hips = { l: 'M28 70 Q18 78 30 86 Q36 80 34 70 Z', r: 'M92 70 Q102 78 90 86 Q84 80 86 70 Z' };
  const pick =
    mood === 'cheer'
      ? up
      : mood === 'wave'
        ? { l: down.l, r: up.r }
        : mood === 'proud'
          ? hips
          : down;
  return (
    <G fill={C.bodyDark}>
      <Path d={pick.l} />
      <Path d={pick.r} />
    </G>
  );
}

function Extras({ mood, behind = false }: { mood: MascotMood; behind?: boolean }) {
  if (behind) {
    if (mood === 'calm') {
      // soft halo for breathing
      return <Circle cx={60} cy={64} r={52} fill={C.body} opacity={0.12} />;
    }
    return null;
  }
  switch (mood) {
    case 'cheer':
      return (
        <G fill={C.gold}>
          <Sparkle x={14} y={20} s={1} />
          <Sparkle x={102} y={16} s={0.8} />
          <Sparkle x={98} y={48} s={0.6} />
        </G>
      );
    case 'wave':
      return (
        <G stroke={C.ink} strokeWidth={2} strokeLinecap="round" fill="none">
          <Path d="M110 24 q4 4 2 9" />
          <Path d="M114 18 q6 6 3 14" />
        </G>
      );
    case 'support':
      return <Path d="M61 92 C48 82 50 72 57 74 C59 74.5 60.5 76 61 78 C61.5 76 63 74.5 65 74 C72 72 74 82 61 92 Z" fill={C.heart} />;
    case 'sleepy':
      return (
        <G stroke={C.ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d="M88 26 h8 l-8 9 h8" />
          <Path d="M100 12 h6 l-6 7 h6" />
        </G>
      );
    case 'proud':
      return <Path d="M61 74 l3.2 6.6 7.3 1 -5.3 5.1 1.3 7.2 -6.5 -3.4 -6.5 3.4 1.3 -7.2 -5.3 -5.1 7.3 -1 z" fill={C.gold} />;
    case 'think':
      return (
        <G fill={C.ink}>
          <Circle cx={92} cy={34} r={2.5} />
          <Circle cx={99} cy={25} r={3.5} />
          <Circle cx={108} cy={14} r={5} />
        </G>
      );
    default:
      return null;
  }
}

function Sparkle({ x, y, s }: { x: number; y: number; s: number }) {
  return <Path d={`M${x} ${y - 7 * s} L${x + 2 * s} ${y - 2 * s} L${x + 7 * s} ${y} L${x + 2 * s} ${y + 2 * s} L${x} ${y + 7 * s} L${x - 2 * s} ${y + 2 * s} L${x - 7 * s} ${y} L${x - 2 * s} ${y - 2 * s} Z`} />;
}
