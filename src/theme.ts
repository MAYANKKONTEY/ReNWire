import { Platform } from 'react-native';

/**
 * Navy + spring green + ocean blue. Every text colour passes WCAG AA (4.5:1) on bg, surface and surface2:
 * text 13.7+, textDim 10.9+, textFaint 5.4+, accent 6.2+, info 7.6+ (lowest value is on surface2).
 *  - navy/slate (#001233 … #979DAC): backgrounds, cards, borders, quiet text
 *  - spring green (#2B9348 … #AACC00): buttons, progress, success
 *  - ocean blue (#48CAE4 … #E7FBFF): text, links, info, calm visuals (breathing, heatmap, Wren)
 */
export const colors = {
  bg: '#001233',
  surface: '#001845',
  surface2: '#002855',
  border: '#33415C',
  text: '#E7FBFF',
  textDim: '#ADE8F4',
  textFaint: '#979DAC',
  accent: '#80B918',
  accentInk: '#001233',
  accentSoft: 'rgba(128, 185, 24, 0.16)',
  info: '#48CAE4',
  infoSoft: 'rgba(72, 202, 228, 0.14)',
  warn: '#F5B451',
  warnSoft: 'rgba(245, 180, 81, 0.12)',
  danger: '#FF6B5E',
  dangerSoft: 'rgba(255, 107, 94, 0.12)',
  sos: '#FF5A4E',
  sosInk: '#001233',
  slip: '#5C677D',
  clean: '#2B9348',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;

/** Names the title fonts are registered under (loaded in the root layout). */
export const FONT_FILES = { display: 'AmaticSC_700Bold', pixel: 'PixelifySans_600SemiBold' } as const;

export const font = {
  family: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }),
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' }),
  /** Hand-drawn titles, in the spirit of "Desert Soul". Amatic SC, SIL OFL 1.1. Titles only: too thin for body text. */
  display: FONT_FILES.display,
  /** Pixel numbers and the Glow Grid game, in the spirit of "Retropix". Pixelify Sans, SIL OFL 1.1. */
  pixel: FONT_FILES.pixel,
} as const;

/**
 * Larger-than-default sizes for easy reading. Display and title use the hand-drawn font, which is
 * narrow and light, so they're set bigger and without synthetic bold (the face is already bold).
 */
export const type = {
  display: { fontFamily: font.display, fontSize: 52, lineHeight: 56, fontWeight: 'normal' as const, letterSpacing: 0.5, color: colors.text },
  title: { fontFamily: font.display, fontSize: 40, lineHeight: 44, fontWeight: 'normal' as const, letterSpacing: 0.4, color: colors.text },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 17, lineHeight: 24, color: colors.text },
  dim: { fontSize: 16, lineHeight: 23, color: colors.textDim },
  small: { fontSize: 14, lineHeight: 20, color: colors.textDim },
  label: { fontSize: 13, fontWeight: '600' as const, letterSpacing: 0.6, textTransform: 'uppercase' as const, color: colors.textFaint },
  /** Pixel font: big numbers and the Glow Grid game. */
  pixel: { fontFamily: font.pixel, fontSize: 30, lineHeight: 36, fontWeight: 'normal' as const, color: colors.text },
};

export const MAX_WIDTH = 560;
