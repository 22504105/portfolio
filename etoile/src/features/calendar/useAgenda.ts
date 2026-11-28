import { deviceTimeZone } from '@/config/timezone';
import { useRepoQuery } from '@/db/useRepoQuery';
import { buildAgenda, type DayAgenda } from '@/domain/agenda';
import { dayBounds } from '@/domain/calendar';
import type { Day } from '@/domain/dates';

const TABLES = ['events', 'event_exceptions', 'tasks', 'projects', 'goals'];

/**
 * Live agenda for [from, to] in the device time zone: event occurrences (recurrence expanded with
 * exceptions), dated tasks and deadlines, grouped by day.
 */
export function useAgenda(from: Day, to: Day): Map<Day, DayAgenda> {
  const timeZone = deviceTimeZone();
  return useRepoQuery(
    TABLES,
    (repos) => {
      const rangeStartIso = new Date(dayBounds(from, timeZone).start).toISOString();
      const rangeEndIso = new Date(dayBounds(to, timeZone).end).toISOString();
      const events = repos.events.listForRange(rangeStartIso, rangeEndIso);
      return buildAgenda({
        from,
        to,
        timeZone,
        events,
        exceptions: repos.events.listExceptions(events.map((e) => e.id)),
        tasks: repos.tasks.listBetween(from, to),
        deadlines: repos.deadlines.listBetween(from, to),
        rangeStartIso,
        rangeEndIso,
      });
    },
    [from, to, timeZone],
  );
}
