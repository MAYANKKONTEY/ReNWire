import { Platform } from 'react-native';

/** Dark, minimal, OS-style palette. Contrast-checked against `bg` (WCAG AA for text). */
export const colors = {
  bg: '#0A0A0C',
  surface: '#141418',
  surface2: '#1C1C22',
  border: '#26262E',
  text: '#F2F2F5',
  textDim: '#A1A1AD',
  textFaint: '#6B6B78',
  accent: '#7CE3C6',
  accentInk: '#06221B',
  accentSoft: 'rgba(124, 227, 198, 0.12)',
  warn: '#F5B451',
  warnSoft: 'rgba(245, 180, 81, 0.12)',
  danger: '#FF6B5E',
  dangerSoft: 'rgba(255, 107, 94, 0.12)',
  sos: '#FF5A4E',
  slip: '#3A2A2E',
  clean: '#2C5F53',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;

export const font = {
  family: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }),
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' }),
} as const;

export const type = {
  display: { fontSize: 34, fontWeight: '700' as const, letterSpacing: -0.6, color: colors.text },
  title: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.3, color: colors.text },
  heading: { fontSize: 17, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 16, lineHeight: 22, color: colors.text },
  dim: { fontSize: 15, lineHeight: 21, color: colors.textDim },
  small: { fontSize: 13, lineHeight: 18, color: colors.textDim },
  label: { fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.6, textTransform: 'uppercase' as const, color: colors.textFaint },
};

export const MAX_WIDTH = 560;
