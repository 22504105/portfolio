import { router } from 'expo-router';

import type { TimedEntry } from '@/domain/agenda';

export { formatDay, longDate, monthName, weekdayName } from './dateFormat';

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
