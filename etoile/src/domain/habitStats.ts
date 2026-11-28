import { addMonths, monthGrid } from './calendar';
import { addDays, compareDays, startOfWeek, type Day } from './dates';
import {
  completionRate,
  currentStreak,
  isLogComplete,
  isPaused,
  isScheduledDay,
  longestStreak,
  type HabitLogSpec,
  type HabitPauseSpec,
  type HabitSpec,
  type Rate,
} from './habits';

/**
 * Habit statistics for the details screen (SPEC §13.2): this week, this month, current and longest
 * streak, overall completion rate and a month heatmap — all built on the §5.9 rules in habits.ts.
 */
export type HabitStats = {
  week: Rate | null;
  month: Rate | null;
  overall: Rate | null;
  current: number;
  longest: number;
};

export function habitStats(
  habit: HabitSpec,
  logs: readonly HabitLogSpec[],
  pauses: readonly HabitPauseSpec[],
  today: Day,
  weekStart: number,
): HabitStats {
  const weekFrom = startOfWeek(today, weekStart);
  const monthFrom = `${today.slice(0, 7)}-01`;
  return {
    week: completionRate(habit, logs, pauses, weekFrom, addDays(weekFrom, 6), today, weekStart),
    month: completionRate(
      habit,
      logs,
      pauses,
      monthFrom,
      addDays(addMonths(today, 1), -1),
      today,
      weekStart,
    ),
    overall: completionRate(habit, logs, pauses, habit.startDate, today, today, weekStart),
    current: currentStreak(habit, logs, pauses, today, weekStart),
    longest: longestStreak(habit, logs, pauses, today, weekStart),
  };
}

export type HeatCell = {
  day: Day;
  inMonth: boolean;
  /**
   * future · before (start date) · paused · rest (not scheduled) · done · partial (some quantity
   * logged, target not reached) · open (scheduled, nothing logged — shown neutrally, never "failed").
   */
  state: 'future' | 'before' | 'paused' | 'rest' | 'done' | 'partial' | 'open';
  /** 0..3 for the heatmap scale (SPEC §6.2: bg → light sage → sage → sageDeep). */
  level: 0 | 1 | 2 | 3;
};

/** Six-week grid for a month, each day classified for the heatmap / history calendar. */
export function monthHeatmap(
  habit: HabitSpec,
  logs: readonly HabitLogSpec[],
  pauses: readonly HabitPauseSpec[],
  month: Day,
  today: Day,
  weekStart: number,
): HeatCell[][] {
  const index = new Map(logs.map((l) => [l.logDate, l]));
  const key = month.slice(0, 7);
  return monthGrid(month, weekStart).map((week) =>
    week.map((day): HeatCell => {
      const inMonth = day.slice(0, 7) === key;
      if (compareDays(day, today) > 0) return { day, inMonth, state: 'future', level: 0 };
      if (compareDays(day, habit.startDate) < 0) return { day, inMonth, state: 'before', level: 0 };
      if (isPaused(day, pauses)) return { day, inMonth, state: 'paused', level: 0 };
      const log = index.get(day);
      if (isLogComplete(habit, log)) return { day, inMonth, state: 'done', level: 3 };
      if (log && log.quantity > 0) {
        const ratio = log.quantity / (habit.targetQuantity ?? 1);
        return { day, inMonth, state: 'partial', level: ratio >= 0.5 ? 2 : 1 };
      }
      if (!isScheduledDay(habit, day, today, pauses))
        return { day, inMonth, state: 'rest', level: 0 };
      return { day, inMonth, state: 'open', level: 0 };
    }),
  );
}

/** Days of a week with whether each was completed — for the habits week grid. */
export function weekCells(
  habit: HabitSpec,
  logs: readonly HabitLogSpec[],
  pauses: readonly HabitPauseSpec[],
  today: Day,
  weekStart: number,
): { day: Day; scheduled: boolean; done: boolean; future: boolean; before: boolean }[] {
  const index = new Map(logs.map((l) => [l.logDate, l]));
  const start = startOfWeek(today, weekStart);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    const future = compareDays(day, today) > 0;
    return {
      day,
      future,
      /** Before the habit's start date: shown empty, never as a rest day. */
      before: compareDays(day, habit.startDate) < 0,
      scheduled: !future && isScheduledDay(habit, day, today, pauses),
      done: isLogComplete(habit, index.get(day)),
    };
  });
}

/**
 * First paused day when the user taps Pause today. If today is already completed the pause starts
 * tomorrow, so pausing never hides a day the user has just done (and never resets the streak).
 */
export function pauseStartDay(habit: HabitSpec, logs: readonly HabitLogSpec[], today: Day): Day {
  const log = logs.find((l) => l.logDate === today);
  return isLogComplete(habit, log) ? addDays(today, 1) : today;
}
