import type { Day } from './dates';

/**
 * How Today arranges the day's tasks (SPEC §10): timed tasks go to Schedule in time order, untimed
 * tasks to Tasks in manual order. Cancelled tasks are not planned (SPEC §5.9) and are not shown.
 */

export type TodayTask = {
  id: string;
  date: Day | null;
  startAt: string | null;
  status: 'todo' | 'in_progress' | 'completed' | 'cancelled';
  sortOrder: number;
  createdAt: string;
};

export function arrangeTodayTasks<T extends TodayTask>(
  day: Day,
  tasks: readonly T[],
): { schedule: T[]; tasks: T[] } {
  const visible = tasks.filter((t) => t.date === day && t.status !== 'cancelled');
  const schedule = visible
    .filter((t) => t.startAt !== null)
    .sort((a, b) => (a.startAt! < b.startAt! ? -1 : a.startAt! > b.startAt! ? 1 : 0));
  const untimed = visible
    .filter((t) => t.startAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.createdAt < b.createdAt ? -1 : 1));
  return { schedule, tasks: untimed };
}

/** Next sort position at the end of a day's list. */
export function nextSortOrder(tasks: readonly { sortOrder: number }[]): number {
  return tasks.reduce((max, t) => Math.max(max, t.sortOrder), -1) + 1;
}

/**
 * New quantity after a stepper press on a count / duration habit: never below 0, never above
 * 100 000 (the validation limit). 0 means "no log for the day".
 */
export function stepQuantity(current: number, delta: number): number {
  return Math.min(100_000, Math.max(0, current + delta));
}

/** Stepper increment: 1 for counts, 5 minutes for durations. */
export function quantityStep(trackingType: 'count' | 'duration'): number {
  return trackingType === 'duration' ? 5 : 1;
}
