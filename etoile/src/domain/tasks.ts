import type { Day } from './dates';
import { addMinutesIso, isoToHhmm, localToIso } from './time';

/**
 * Task rules for the planner (SPEC §11.3). Pure, so reschedule / duplicate / reorder behave the same
 * from Today, the day view and the inbox.
 */

export type ScheduledFields = {
  date: Day | null;
  startAt: string | null;
  endAt: string | null;
};

/**
 * Moves a task to another day (or to the Inbox with `null`). A timed task keeps its local time of
 * day and its length; moving to the Inbox drops the time (an inbox task has no day to be timed on).
 */
export function rescheduleFields(task: ScheduledFields, date: Day | null): ScheduledFields {
  if (date === null) return { date: null, startAt: null, endAt: null };
  if (!task.startAt) return { date, startAt: null, endAt: null };
  const startAt = localToIso(date, isoToHhmm(task.startAt));
  const length = task.endAt ? Date.parse(task.endAt) - Date.parse(task.startAt) : 0;
  return {
    date,
    startAt,
    endAt: task.endAt ? addMinutesIso(startAt, Math.round(length / 60_000)) : null,
  };
}

/** Sets a timed slot on a day: start at `time`, end after `minutes` (or keep untimed end null). */
export function slotFields(date: Day, time: string, minutes: number | null): ScheduledFields {
  const startAt = localToIso(date, time);
  return { date, startAt, endAt: minutes ? addMinutesIso(startAt, minutes) : null };
}

/**
 * Moves the item at `from` to `to` and returns the ids in their new order. Out-of-range indexes
 * leave the order unchanged.
 */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Sort orders for a list after a move: only the rows whose position changed need an update. */
export function changedSortOrders(
  ordered: readonly { id: string; sortOrder: number }[],
): { id: string; sortOrder: number }[] {
  return ordered
    .map((row, index) => ({ id: row.id, sortOrder: index, previous: row.sortOrder }))
    .filter((row) => row.sortOrder !== row.previous)
    .map(({ id, sortOrder }) => ({ id, sortOrder }));
}
