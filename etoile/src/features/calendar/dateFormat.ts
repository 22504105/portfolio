import type { Day } from '@/domain/dates';
import { currentLocale } from '@/i18n';

/** Date formatting for plain days (no navigation imports, safe for any module). */

/** A plain date as a UTC instant: formatted with timeZone 'UTC' it is the same day everywhere. */
const utcDay = (day: Day) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function formatDay(day: Day, options: Intl.DateTimeFormatOptions): string {
  return cap(
    new Intl.DateTimeFormat(currentLocale(), { ...options, timeZone: 'UTC' }).format(utcDay(day)),
  );
}

/** Localized weekday name for a JS weekday (0 = Sunday); 7 January 2024 was a Sunday. */
export function weekdayName(jsDay: number, style: 'long' | 'short' | 'narrow'): string {
  return formatDay(`2024-01-${String(7 + jsDay).padStart(2, '0')}`, { weekday: style });
}

/** "November" (standalone month name, nominative in Russian). */
export function monthName(day: Day): string {
  return cap(
    new Intl.DateTimeFormat(currentLocale(), { month: 'long', timeZone: 'UTC' })
      .formatToParts(utcDay(day))
      .find((p) => p.type === 'month')?.value ?? '',
  );
}

export function longDate(day: Day): string {
  return formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' });
}
