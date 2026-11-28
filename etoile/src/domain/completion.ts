import type { Day } from './dates';
import {
  isDue,
  isLogComplete,
  type HabitLogSpec,
  type HabitPauseSpec,
  type HabitSpec,
} from './habits';

export type TaskSpec = {
  date: Day | null;
  status: 'todo' | 'in_progress' | 'completed' | 'cancelled';
};

export type HabitWithHistory = {
  habit: HabitSpec & { archivedAt?: string | null };
  logs: readonly HabitLogSpec[];
  pauses: readonly HabitPauseSpec[];
};

export type DailyCompletion = { done: number; planned: number };

/**
 * Daily completion for Today (SPEC §5.9): completed ÷ planned, where planned = the day's tasks
 * (not cancelled) + habits due that day (not paused, not archived). Returns null when nothing is
 * planned, so the UI shows an empty state instead of 0%.
 */
export function dailyCompletion(
  day: Day,
  tasks: readonly TaskSpec[],
  habits: readonly HabitWithHistory[],
  weekStart: number,
): DailyCompletion | null {
  let planned = 0;
  let done = 0;

  for (const task of tasks) {
    if (task.date !== day || task.status === 'cancelled') continue;
    planned++;
    if (task.status === 'completed') done++;
  }

  for (const { habit, logs, pauses } of habits) {
    if (habit.archivedAt) continue;
    if (!isDue(habit, day, logs, pauses, weekStart)) continue;
    planned++;
    if (
      isLogComplete(
        habit,
        logs.find((l) => l.logDate === day),
      )
    )
      done++;
  }

  return planned === 0 ? null : { done, planned };
}
