import { addDays, compareDays, daysBetween, startOfWeek, weekday, type Day } from './dates';

/**
 * Habit rules (SPEC §5.9). Pure functions over plain data so they are fully unit-tested and
 * shared by Today, habit details and reviews.
 */

export type HabitSpec = {
  trackingType: 'done' | 'count' | 'duration';
  targetQuantity: number | null;
  frequencyType: 'daily' | 'weekdays' | 'times_per_week';
  /** Bit i = JS weekday i (0 = Sunday … 6 = Saturday). */
  weekdays: number | null;
  timesPerWeek: number | null;
  startDate: Day;
};

export type HabitPauseSpec = { startDate: Day; endDate: Day | null };
export type HabitLogSpec = { logDate: Day; quantity: number };

export function isPaused(day: Day, pauses: readonly HabitPauseSpec[]): boolean {
  return pauses.some(
    (p) =>
      compareDays(day, p.startDate) >= 0 &&
      (p.endDate === null || compareDays(day, p.endDate) <= 0),
  );
}

/** A log completes the occurrence: any log for `done`, quantity ≥ target for count/duration. */
export function isLogComplete(habit: HabitSpec, log: HabitLogSpec | undefined): boolean {
  if (!log) return false;
  if (habit.trackingType === 'done') return log.quantity > 0;
  return log.quantity >= (habit.targetQuantity ?? 1);
}

/**
 * Day-level eligibility: inside [start_date, today], matches the frequency pattern and not paused.
 * For "N times per week" every non-paused day is eligible; whether it is *due* depends on how many
 * days of that week are already done (see `isDue`).
 */
export function isScheduledDay(
  habit: HabitSpec,
  day: Day,
  today: Day,
  pauses: readonly HabitPauseSpec[],
): boolean {
  if (compareDays(day, habit.startDate) < 0 || compareDays(day, today) > 0) return false;
  if (isPaused(day, pauses)) return false;
  if (habit.frequencyType === 'weekdays')
    return ((habit.weekdays ?? 0) & (1 << weekday(day))) !== 0;
  return true;
}

type LogIndex = Map<Day, HabitLogSpec>;

function indexLogs(logs: readonly HabitLogSpec[]): LogIndex {
  return new Map(logs.map((l) => [l.logDate, l]));
}

function completedDaysInWeek(
  habit: HabitSpec,
  weekStartDay: Day,
  until: Day,
  index: LogIndex,
): number {
  let done = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStartDay, i);
    if (compareDays(d, until) > 0) break;
    if (isLogComplete(habit, index.get(d))) done++;
  }
  return done;
}

/** Non-paused days of the week inside [start_date, until]. */
function eligibleDaysInWeek(
  habit: HabitSpec,
  weekStartDay: Day,
  until: Day,
  pauses: readonly HabitPauseSpec[],
): number {
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStartDay, i);
    if (compareDays(d, until) > 0) break;
    if (isScheduledDay(habit, d, until, pauses)) n++;
  }
  return n;
}

/** Weekly target, reduced when the habit started mid-week or days are paused. */
function weekTarget(habit: HabitSpec, eligible: number): number {
  return Math.min(habit.timesPerWeek ?? 1, eligible);
}

/**
 * Should the habit appear as "to do" on `day` (Today, daily completion)?
 * - daily / weekdays: when the day is scheduled;
 * - N times per week: when the day is eligible and either it is already done that day or the
 *   week's target is not yet met.
 */
export function isDue(
  habit: HabitSpec,
  day: Day,
  logs: readonly HabitLogSpec[],
  pauses: readonly HabitPauseSpec[],
  weekStart: number,
): boolean {
  if (!isScheduledDay(habit, day, day, pauses)) return false;
  if (habit.frequencyType !== 'times_per_week') return true;
  const index = indexLogs(logs);
  if (isLogComplete(habit, index.get(day))) return true;
  const week = startOfWeek(day, weekStart);
  return completedDaysInWeek(habit, week, day, index) < (habit.timesPerWeek ?? 1);
}

/**
 * Current streak. Daily / weekdays: consecutive *scheduled* days completed, walking back from
 * today; unscheduled and paused days are skipped, an unfinished today does not break the streak.
 * N per week: consecutive weeks whose target was met; the current week counts once met and does not
 * break the streak while in progress.
 */
export function currentStreak(
  habit: HabitSpec,
  logs: readonly HabitLogSpec[],
  pauses: readonly HabitPauseSpec[],
  today: Day,
  weekStart: number,
): number {
  const index = indexLogs(logs);
  if (habit.frequencyType === 'times_per_week') {
    let streak = 0;
    let week = startOfWeek(today, weekStart);
    const firstWeek = startOfWeek(habit.startDate, weekStart);
    let isCurrent = true;
    while (compareDays(week, firstWeek) >= 0) {
      const until = isCurrent ? today : addDays(week, 6);
      const eligible = eligibleDaysInWeek(habit, week, until, pauses);
      const done = completedDaysInWeek(habit, week, until, index);
      if (isCurrent) {
        if (done >= (habit.timesPerWeek ?? 1)) streak++;
      } else if (eligible > 0) {
        if (done >= weekTarget(habit, eligible)) streak++;
        else break;
      }
      isCurrent = false;
      week = addDays(week, -7);
    }
    return streak;
  }

  let streak = 0;
  for (let d = today; compareDays(d, habit.startDate) >= 0; d = addDays(d, -1)) {
    if (!isScheduledDay(habit, d, today, pauses)) continue;
    if (isLogComplete(habit, index.get(d))) streak++;
    else if (d !== today) break;
  }
  return streak;
}

/** Longest streak from start_date to today, by the same rules as `currentStreak`. */
export function longestStreak(
  habit: HabitSpec,
  logs: readonly HabitLogSpec[],
  pauses: readonly HabitPauseSpec[],
  today: Day,
  weekStart: number,
): number {
  if (compareDays(habit.startDate, today) > 0) return 0;
  const index = indexLogs(logs);
  let best = 0;
  let run = 0;

  if (habit.frequencyType === 'times_per_week') {
    const lastWeek = startOfWeek(today, weekStart);
    for (
      let week = startOfWeek(habit.startDate, weekStart);
      compareDays(week, lastWeek) <= 0;
      week = addDays(week, 7)
    ) {
      const isCurrent = week === lastWeek;
      const until = isCurrent ? today : addDays(week, 6);
      const eligible = eligibleDaysInWeek(habit, week, until, pauses);
      const done = completedDaysInWeek(habit, week, until, index);
      const target = isCurrent ? (habit.timesPerWeek ?? 1) : weekTarget(habit, eligible);
      if (eligible === 0 && !isCurrent) continue; // fully paused week: skipped
      if (done >= target) run++;
      else if (!isCurrent) run = 0;
      best = Math.max(best, run);
    }
    return best;
  }

  for (const d of daysBetween(habit.startDate, today)) {
    if (!isScheduledDay(habit, d, today, pauses)) continue;
    if (isLogComplete(habit, index.get(d))) run++;
    else if (d !== today) run = 0;
    best = Math.max(best, run);
  }
  return best;
}

export type Rate = { completed: number; scheduled: number; ratio: number };

/**
 * Completion rate in [from, to], counting past days and today only (SPEC §5.9). Returns null when
 * nothing was scheduled (never a fake 0%).
 * - daily / weekdays: completed scheduled days ÷ scheduled days.
 * - N per week: per week, min(done, target) ÷ target, where target = min(N, eligible days). The
 *   week containing today counts only what is already done (it is still in progress), so an
 *   unfinished week never lowers the rate.
 */
export function completionRate(
  habit: HabitSpec,
  logs: readonly HabitLogSpec[],
  pauses: readonly HabitPauseSpec[],
  from: Day,
  to: Day,
  today: Day,
  weekStart: number,
): Rate | null {
  const start = compareDays(from, habit.startDate) > 0 ? from : habit.startDate;
  const end = compareDays(to, today) < 0 ? to : today;
  if (compareDays(start, end) > 0) return null;
  const index = indexLogs(logs);
  let completed = 0;
  let scheduled = 0;

  if (habit.frequencyType === 'times_per_week') {
    const currentWeek = startOfWeek(today, weekStart);
    for (
      let week = startOfWeek(start, weekStart);
      compareDays(week, end) <= 0;
      week = addDays(week, 7)
    ) {
      let eligible = 0;
      let done = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDays(week, i);
        if (compareDays(d, start) < 0 || compareDays(d, end) > 0) continue;
        if (!isScheduledDay(habit, d, today, pauses)) continue;
        eligible++;
        if (isLogComplete(habit, index.get(d))) done++;
      }
      if (eligible === 0) continue;
      const target = weekTarget(habit, eligible);
      const counted = Math.min(done, target);
      completed += counted;
      scheduled += week === currentWeek ? counted : target;
    }
  } else {
    for (const d of daysBetween(start, end)) {
      if (!isScheduledDay(habit, d, today, pauses)) continue;
      scheduled++;
      if (isLogComplete(habit, index.get(d))) completed++;
    }
  }

  return scheduled === 0 ? null : { completed, scheduled, ratio: completed / scheduled };
}
