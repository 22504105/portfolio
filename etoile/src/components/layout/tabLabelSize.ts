/**
 * One font size for every tab label, so labels never differ in size from tab to tab
 * (SPEC §8: shrink from 12 sp down to 10 sp, then truncate — never wrap).
 *
 * The estimate uses an average uppercase Manrope Medium advance of ~0.70 em plus the letter
 * spacing; truncation (`numberOfLines={1}`) is the safety net if a label is wider than estimated.
 */
export const TAB_LABEL = {
  base: 12,
  min: 10,
  letterSpacing: 0.8,
  advanceEm: 0.7,
} as const;

/**
 * @param slotWidth   usable width of one tab slot in dp (after horizontal padding)
 * @param fontScale   system font scale (PixelRatio.getFontScale())
 * @param longestChars length of the longest label in characters
 * @returns font size in dp to render with `allowFontScaling={false}`
 */
export function tabLabelSize(slotWidth: number, fontScale: number, longestChars: number): number {
  const wanted = TAB_LABEL.base * Math.max(1, fontScale);
  if (longestChars <= 0 || slotWidth <= 0) return wanted;
  const fits = (slotWidth / longestChars - TAB_LABEL.letterSpacing) / TAB_LABEL.advanceEm;
  return Math.max(TAB_LABEL.min, Math.min(wanted, fits));
}
