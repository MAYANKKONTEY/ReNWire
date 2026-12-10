import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme';

export type IconName = 'today' | 'insights' | 'plan' | 'progress' | 'settings' | 'plus' | 'lock' | 'people' | 'chevron' | 'close' | 'check';

/** Tiny stroke icon set (24×24) — avoids pulling in an icon font. */
export function Icon({ name, size = 24, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'today' && (
        <>
          <Circle cx={12} cy={12} r={8} {...p} />
          <Circle cx={12} cy={12} r={2.5} fill={color} />
        </>
      )}
      {name === 'insights' && (
        <>
          <Rect x={4} y={12} width={3.5} height={8} rx={1} {...p} />
          <Rect x={10.25} y={5} width={3.5} height={15} rx={1} {...p} />
          <Rect x={16.5} y={9} width={3.5} height={11} rx={1} {...p} />
        </>
      )}
      {name === 'plan' && (
        <>
          <Path d="M9 6h11M9 12h11M9 18h11" {...p} />
          <Path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" {...p} />
        </>
      )}
      {name === 'progress' && (
        <>
          <Circle cx={12} cy={12} r={8} {...p} stroke={colors.border} />
          <Path d="M12 4a8 8 0 1 1-7.6 5.5" {...p} />
        </>
      )}
      {name === 'settings' && (
        <>
          <Path d="M4 7h10M18 7h2M4 17h2M10 17h10" {...p} />
          <Circle cx={16} cy={7} r={2} {...p} />
          <Circle cx={8} cy={17} r={2} {...p} />
        </>
      )}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...p} />}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
      {name === 'chevron' && <Path d="M9 6l6 6-6 6" {...p} />}
      {name === 'lock' && (
        <>
          <Rect x={5} y={11} width={14} height={9} rx={2} {...p} />
          <Path d="M8 11V8a4 4 0 0 1 8 0v3" {...p} />
        </>
      )}
      {name === 'people' && (
        <>
          <Circle cx={9} cy={9} r={3} {...p} />
          <Path d="M3.5 19a5.5 5.5 0 0 1 11 0" {...p} />
          <Circle cx={17} cy={10} r={2.3} {...p} />
          <Path d="M16 14.6a4.5 4.5 0 0 1 4.5 4.4" {...p} />
        </>
      )}
    </Svg>
  );
}
