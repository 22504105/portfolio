import { StyleSheet, type TextStyle } from 'react-native';

/** Spacing scale, 4-point grid (SPEC §6.4). Index names keep call sites readable. */
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 56,
} as const;

export const radius = {
  sm: 4,
  md: 8,
  /** Bottom sheets only. */
  lg: 14,
  pill: 999,
} as const;

export const borderWidth = {
  hairline: StyleSheet.hairlineWidth,
  thin: 1,
  /** Accent edge on calendar blocks (SPEC §11.1). */
  accent: 2,
} as const;

export const iconSize = { sm: 16, md: 20, lg: 24 } as const;

/** Minimum touch target in dp (SPEC §6.4). */
export const touchTarget = 48;

export const motion = {
  fast: 150,
  base: 200,
  slow: 250,
} as const;

/** Font family names as registered by `useEtoileFonts()` (see fonts.ts). */
export const fontFamily = {
  serifSemiBold: 'CormorantGaramond_600SemiBold',
  serifSemiBoldItalic: 'CormorantGaramond_600SemiBold_Italic',
  serifItalic: 'CormorantGaramond_500Medium_Italic',
  sansRegular: 'Manrope_400Regular',
  sansMedium: 'Manrope_500Medium',
  sansSemiBold: 'Manrope_600SemiBold',
} as const;

export type TypographyVariant =
  | 'display'
  | 'headline'
  | 'title'
  | 'eyebrow'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'micro'
  | 'numeric'
  | 'diary';

/** Typography scale (SPEC §6.3). Colours are applied by the Text component. */
export const typography: Record<TypographyVariant, TextStyle> = {
  display: { fontFamily: fontFamily.serifSemiBoldItalic, fontSize: 40, lineHeight: 44 },
  headline: { fontFamily: fontFamily.serifSemiBold, fontSize: 30, lineHeight: 36 },
  title: { fontFamily: fontFamily.serifSemiBold, fontSize: 22, lineHeight: 28 },
  eyebrow: {
    fontFamily: fontFamily.sansMedium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  body: { fontFamily: fontFamily.sansRegular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fontFamily.sansMedium, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fontFamily.sansMedium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fontFamily.sansRegular, fontSize: 12, lineHeight: 16 },
  /** Tab-bar star and the smallest decorative marks only. */
  micro: { fontFamily: fontFamily.sansMedium, fontSize: 10, lineHeight: 12 },
  numeric: {
    fontFamily: fontFamily.sansMedium,
    fontSize: 16,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  /** Diary exception: reflection answers and journal read mode (SPEC §6.3). */
  diary: { fontFamily: fontFamily.serifItalic, fontSize: 18, lineHeight: 28 },
};

/** Decorative display text may cap font scaling; everything else scales freely. */
export const maxFontScale = { display: 1.3 } as const;

export const shadow = {
  none: {},
  /** Floating elements only: FAB, sheets (SPEC §6.4). */
  soft: {
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
} as const;
