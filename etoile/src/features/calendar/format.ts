import { router } from 'expo-router';

import type { TimedEntry } from '@/domain/agenda';
import type { Day } from '@/domain/dates';
import { currentLocale } from '@/i18n';

const fromDay = (day: Day) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function formatDay(day: Day, options: Intl.DateTimeFormatOptions): string {
  return cap(new Intl.DateTimeFormat(currentLocale(), options).format(fromDay(day)));
}

/** "November" (standalone month name, nominative in Russian). */
export function monthName(day: Day): string {
  return cap(
    new Intl.DateTimeFormat(currentLocale(), { month: 'long' })
      .formatToParts(fromDay(day))
      .find((p) => p.type === 'month')?.value ?? '',
  );
}

export function longDate(day: Day): string {
  return formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Opens the details screen of a calendar entry. */
export function openEntry(
  entry: TimedEntry | { kind: 'event'; eventId: string; originalStartAt: string },
) {
  if (entry.kind === 'event') {
    router.push({
      pathname: '/event/[id]',
      params: { id: entry.eventId, occ: entry.originalStartAt },
    });
  } else {
    router.push({ pathname: '/task/[id]', params: { id: entry.taskId } });
  }
}

export function openTask(taskId: string) {
  router.push({ pathname: '/task/[id]', params: { id: taskId } });
}
