import type { ColorKey } from './colors';

/** WCAG relative luminance of a `#RRGGBB` colour. */
export function relativeLuminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Expected #RRGGBB, got ${hex}`);
  const value = parseInt(match[1], 16);
  const channels = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG contrast ratio between two `#RRGGBB` colours (1..21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export type ContrastPair = {
  fg: ColorKey;
  bg: ColorKey;
  /** 4.5 for body text, 3 for large text and icons (SPEC §6.2 "Contrast rule"). */
  min: number;
  /** Lower minimum for the dark theme, when the pairing is limited there (documented). */
  minDark?: number;
  note: string;
};

/**
 * Every text/background pairing the UI is allowed to use. If a component starts using a new
 * pairing, add it here so the contrast test covers it.
 */
export const contrastPairs: readonly ContrastPair[] = [
  { fg: 'text', bg: 'bg', min: 4.5, note: 'body text' },
  { fg: 'text', bg: 'surface', min: 4.5, note: 'text in sheets and inputs' },
  { fg: 'text', bg: 'surfaceAlt', min: 4.5, note: 'text on selected rows' },
  { fg: 'textSecondary', bg: 'bg', min: 4.5, note: 'secondary text' },
  { fg: 'textSecondary', bg: 'surface', min: 4.5, note: 'secondary text in sheets' },
  { fg: 'primary', bg: 'bg', min: 4.5, note: 'links, active tab, small accent text' },
  { fg: 'primary', bg: 'surface', min: 4.5, note: 'accent text in sheets' },
  { fg: 'onPrimary', bg: 'primary', min: 4.5, note: 'button label' },
  { fg: 'sageDeep', bg: 'bg', min: 4.5, note: 'success text, income amounts' },
  { fg: 'mistyDeep', bg: 'bg', min: 4.5, note: 'info text' },
  { fg: 'error', bg: 'bg', min: 4.5, note: 'error text' },
  { fg: 'error', bg: 'surface', min: 4.5, note: 'field error text in sheets' },
  { fg: 'warning', bg: 'bg', min: 4.5, note: 'warning text' },
  { fg: 'text', bg: 'blush', min: 4.5, note: 'chip text (always text colour)' },
  // Dark sage is a fill colour: icons and large text only (docs/design-system.md, DS-2).
  { fg: 'text', bg: 'sage', min: 4.5, minDark: 3, note: 'text on sage fill' },
  { fg: 'text', bg: 'misty', min: 4.5, note: 'text on misty fill' },
  { fg: 'disabledText', bg: 'bg', min: 3, note: 'disabled text (exempt from AA, kept legible)' },
  { fg: 'rosewood', bg: 'bg', min: 3, note: 'large headings, markers, figures only' },
];
