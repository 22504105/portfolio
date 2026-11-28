import { spanDays } from './calendar';
import { addDays, compareDays, type Day } from './dates';
import { expandEvent, type EventLike, type ExceptionLike } from './recurrence';

/**
 * Builds what the calendar and Today show for a range of days (SPEC §11.1, §10): event
 * occurrences, timed and untimed tasks and deadlines, each read from its own table and grouped
 * by day — nothing is copied.
 */

export type TaskLike = {
  id: string;
  title: string;
  date: Day | null;
  startAt: string | null;
  endAt: string | null;
  durationMinutes: number | null;
  status: 'todo' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  sortOrder: number;
  rrule: string | null;
};

export type DeadlineLike = { kind: 'project' | 'goal'; id: string; title: string; date: Day };

export type EventEntry = {
  kind: 'event';
  key: string;
  title: string;
  subtitle: string | null;
  startAt: string;
  endAt: string;
  allDay: boolean;
  eventId: string;
  originalStartAt: string;
  recurring: boolean;
};

export type TaskEntry = {
  kind: 'task';
  key: string;
  title: string;
  startAt: string;
  endAt: string;
  taskId: string;
  done: boolean;
  priority: TaskLike['priority'];
  recurring: boolean;
};

export type TimedEntry = EventEntry | TaskEntry;

export type DayAgenda = {
  day: Day;
  allDay: EventEntry[];
  timed: TimedEntry[];
  untimed: TaskLike[];
  deadlines: DeadlineLike[];
};

/** A timed task without an end lasts its estimate, or 30 minutes. */
export const DEFAULT_TASK_MINUTES = 30;

export function buildAgenda(input: {
  from: Day;
  to: Day;
  timeZone: string;
  events: readonly EventLike[];
  exceptions: readonly ExceptionLike[];
  tasks: readonly TaskLike[];
  deadlines: readonly DeadlineLike[];
  rangeStartIso: string;
  rangeEndIso: string;
}): Map<Day, DayAgenda> {
  const days = new Map<Day, DayAgenda>();
  for (let d = input.from; compareDays(d, input.to) <= 0; d = addDays(d, 1)) {
    days.set(d, { day: d, allDay: [], timed: [], untimed: [], deadlines: [] });
  }

  for (const event of input.events) {
    const exceptions = input.exceptions.filter((x) => x.eventId === event.id);
    for (const o of expandEvent(event, exceptions, input.rangeStartIso, input.rangeEndIso)) {
      const entry: EventEntry = {
        kind: 'event',
        key: o.key,
        title: o.title,
        subtitle: o.location,
        startAt: o.startAt,
        endAt: o.endAt,
        allDay: o.allDay,
        eventId: o.eventId,
        originalStartAt: o.originalStartAt,
        recurring: o.recurring,
      };
      for (const day of spanDays(o, input.timeZone)) {
        const agenda = days.get(day);
        if (!agenda) continue;
        (o.allDay ? agenda.allDay : agenda.timed).push(entry);
      }
    }
  }

  for (const task of input.tasks) {
    if (!task.date || task.status === 'cancelled') continue;
    const agenda = days.get(task.date);
    if (!agenda) continue;
    if (!task.startAt) {
      agenda.untimed.push(task);
      continue;
    }
    const end =
      task.endAt ??
      new Date(
        Date.parse(task.startAt) + (task.durationMinutes ?? DEFAULT_TASK_MINUTES) * 60_000,
      ).toISOString();
    agenda.timed.push({
      kind: 'task',
      key: `task:${task.id}`,
      title: task.title,
      startAt: task.startAt,
      endAt: end,
      taskId: task.id,
      done: task.status === 'completed',
      priority: task.priority,
      recurring: task.rrule !== null,
    });
  }

  for (const deadline of input.deadlines) days.get(deadline.date)?.deadlines.push(deadline);

  for (const agenda of days.values()) {
    agenda.timed.sort((a, b) => (a.startAt < b.startAt ? -1 : a.startAt > b.startAt ? 1 : 0));
    agenda.untimed.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  return days;
}

/** Marker kinds present on a day, for the month grid (shape + colour, SPEC §6.2). */
export function dayMarkers(
  agenda: DayAgenda | undefined,
): ('event' | 'task' | 'projectDeadline' | 'goalDeadline')[] {
  if (!agenda) return [];
  const out: ('event' | 'task' | 'projectDeadline' | 'goalDeadline')[] = [];
  if (agenda.allDay.length || agenda.timed.some((e) => e.kind === 'event')) out.push('event');
  if (agenda.untimed.length || agenda.timed.some((e) => e.kind === 'task')) out.push('task');
  if (agenda.deadlines.some((d) => d.kind === 'project')) out.push('projectDeadline');
  if (agenda.deadlines.some((d) => d.kind === 'goal')) out.push('goalDeadline');
  return out;
}
