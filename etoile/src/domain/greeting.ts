/**
 * Greeting by local time (SPEC §5.8, §10). The French eyebrow is decorative; the localized line
 * carries the meaning.
 */
export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

/** 05:00–11:59 morning, 12:00–17:59 afternoon, 18:00–22:59 evening, otherwise night. */
export function dayPart(hour: number): DayPart {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new RangeError(`hour must be an integer 0..23, got ${hour}`);
  }
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

/** "Bonjour" until 18:00, "Bonsoir" from 18:00 (and through the night). */
export function frenchEyebrow(part: DayPart): 'eyebrowMorning' | 'eyebrowEvening' {
  return part === 'morning' || part === 'afternoon' ? 'eyebrowMorning' : 'eyebrowEvening';
}
