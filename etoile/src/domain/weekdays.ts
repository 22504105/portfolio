/**
 * Weekday bitmask helpers (D-022: bit i = JS weekday i, 0 = Sunday … 6 = Saturday).
 */

/** The seven JS weekdays in display order for a week starting on `weekStart`. */
export function weekdayOrder(weekStart: number): number[] {
  return Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
}

export function hasWeekday(mask: number, day: number): boolean {
  return (mask & (1 << day)) !== 0;
}

export function toggleWeekday(mask: number, day: number): number {
  return mask ^ (1 << day);
}

/** Monday–Friday. */
export const WORKDAYS_MASK = 0b0111110;
export const ALL_DAYS_MASK = 0b1111111;
