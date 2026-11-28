/**
 * Colour tokens — Palette B (SPEC §6.2, [FIXED]).
 * Screens never use hex values directly; they read these tokens through `useTheme()`.
 */

/** Keys of single-colour tokens (excludes the chart/heatmap scales). */
export type ColorKey = Exclude<keyof ColorTokens, 'chart' | 'heatmap'>;

export type ColorTokens = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  blush: string;
  rosewood: string;
  primary: string;
  /** Pressed state of `primary` (darker in light theme, lighter in dark). */
  primaryPressed: string;
  onPrimary: string;
  sage: string;
  sageDeep: string;
  misty: string;
  mistyDeep: string;
  text: string;
  textSecondary: string;
  border: string;
  disabledFill: string;
  disabledText: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  /** Dimmed backdrop behind sheets and dialogs. */
  scrim: string;
  /** Categorical chart colours in order (SPEC §6.2 "Charts"). */
  chart: readonly string[];
  /** Habit heatmap scale, lowest → highest. */
  heatmap: readonly string[];
};

export const lightColors: ColorTokens = {
  bg: '#FFF7E6',
  surface: '#FFFCF5',
  surfaceAlt: '#F5ECD8',
  blush: '#F7C8D3',
  rosewood: '#B46A72',
  primary: '#9A5560',
  primaryPressed: '#80434D',
  onPrimary: '#FFF7E6',
  sage: '#A8B58A',
  sageDeep: '#5A6842',
  misty: '#A9B7C6',
  mistyDeep: '#4A5C70',
  text: '#2D3A47',
  textSecondary: '#5E6B78',
  border: '#DDDDD9',
  disabledFill: '#D5D9DD',
  disabledText: '#7D8792',
  success: '#5A6842',
  warning: '#8A5A12',
  error: '#A33A3A',
  info: '#4A5C70',
  scrim: 'rgba(45, 58, 71, 0.45)',
  chart: ['#B46A72', '#A8B58A', '#A9B7C6', '#F7C8D3', '#2D3A47', '#9A5560'],
  heatmap: ['#FFF7E6', '#E3E8D2', '#A8B58A', '#5A6842'],
};

export const darkColors: ColorTokens = {
  bg: '#1C232B',
  surface: '#252E38',
  surfaceAlt: '#2F3945',
  blush: '#4A3038',
  rosewood: '#C98088',
  primary: '#E3A3AA',
  primaryPressed: '#EDBDC2',
  onPrimary: '#2A1A20',
  sage: '#7E8C62',
  sageDeep: '#B8C79A',
  misty: '#5C6B7C',
  mistyDeep: '#A9B7C6',
  text: '#F3EDE2',
  textSecondary: '#A9B4C0',
  border: '#3A4553',
  disabledFill: '#3F4A57',
  disabledText: '#7C8794',
  success: '#B8C79A',
  warning: '#E0B060',
  error: '#E58A8A',
  info: '#A9B7C6',
  scrim: 'rgba(0, 0, 0, 0.55)',
  // Dark charts use light variants, never the dark fill tokens (SPEC §6.2).
  chart: ['#C98088', '#A8B58A', '#A9B7C6', '#E8B4C0', '#F3EDE2', '#E3A3AA'],
  heatmap: ['#1C232B', '#3A4A35', '#7E8C62', '#B8C79A'],
};
