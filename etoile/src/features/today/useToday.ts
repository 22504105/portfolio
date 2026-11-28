import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';

import { useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { useRepoQuery } from '@/db/useRepoQuery';
import { useAgenda } from '@/features/calendar/useAgenda';
import { usePreferences } from '@/db/hooks';
import {
  useActiveHabits,
  useCategories,
  useHabitPauses,
  useProfile,
  useRecentHabitLogs,
  useTasksForDay,
} from '@/db/live';
import type { Habit, HabitLog } from '@/db/repositories';
import { dailyCompletion } from '@/domain/completion';
import type { EventEntry } from '@/domain/agenda';
import { addDays, localDay } from '@/domain/dates';
import { isDue, isLogComplete } from '@/domain/habits';
import { arrangeTodayTasks } from '@/domain/today';

import { createTodayActions } from './actions';

/** Re-render once a minute so the greeting and the day follow the clock (midnight included). */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export type TodayHabit = { habit: Habit; log: HabitLog | undefined; done: boolean };

/**
 * Everything Today shows, read live from SQLite, plus the actions it offers. All numbers come from
 * the domain functions (SPEC §5.9); this hook only wires data to them.
 */
export function useToday() {
  const now = useNow();
  const day = localDay(now);
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const profile = useProfile();
  const dayTasks = useTasksForDay(day);
  const habits = useActiveHabits();
  const logs = useRecentHabitLogs(day);
  const pauses = useHabitPauses();
  const taskCategories = useCategories('task');
  // Today's events (Phase 2) and the Inbox / deadlines, read live from their own tables.
  const agenda = useAgenda(day, day).get(day);
  const extras = useRepoQuery(
    ['tasks', 'projects', 'goals'],
    (r) => ({
      inbox: r.tasks.listInbox().filter((x) => x.status !== 'cancelled').length,
      deadlines: r.deadlines.listBetween(day, addDays(day, 7)),
    }),
    [day],
  );
  const weekStart = preferences?.weekStart ?? 1;

  const loaded = !!(preferences && dayTasks && habits && logs && pauses);

  const data = useMemo(() => {
    if (!dayTasks || !habits || !logs || !pauses) return null;
    const { schedule, tasks } = arrangeTodayTasks(day, dayTasks);
    const history = habits.map((habit) => ({
      habit,
      logs: logs.filter((l) => l.habitId === habit.id),
      pauses: pauses.filter((p) => p.habitId === habit.id),
    }));
    const dueHabits: TodayHabit[] = history
      .filter((h) => isDue(h.habit, day, h.logs, h.pauses, weekStart))
      .map((h) => {
        const log = h.logs.find((l) => l.logDate === day);
        return { habit: h.habit, log, done: isLogComplete(h.habit, log) };
      });
    const completion = dailyCompletion(day, dayTasks, history, weekStart);
    const tasksDone = [...schedule, ...tasks].filter((x) => x.status === 'completed').length;
    const habitsDone = dueHabits.filter((h) => h.done).length;
    return { schedule, tasks, dueHabits, completion, tasksDone, habitsDone };
  }, [day, dayTasks, habits, logs, pauses, weekStart]);

  const categoryName = useMemo(() => {
    const map = new Map((taskCategories ?? []).map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? map.get(id) : undefined);
  }, [taskCategories]);

  const actions = useMemo(
    () =>
      createTodayActions({
        repos,
        toast,
        day,
        feedback: {
          success: () =>
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
          selection: () => Haptics.selectionAsync().catch(() => {}),
        },
      }),
    [repos, toast, day],
  );

  return {
    now,
    day,
    loaded,
    preferences,
    name: profile?.displayName.trim() ?? '',
    data,
    events: agenda?.timed.filter((e): e is EventEntry => e.kind === 'event') ?? [],
    allDayEvents: agenda?.allDay ?? [],
    inboxCount: extras.inbox,
    deadlines: extras.deadlines,
    /** Any active habit at all (not just today's) — hides the "Try:" suggestions. */
    hasAnyHabit: (habits?.length ?? 0) > 0,
    categoryName,
    setTaskDone: actions.setTaskDone,
    toggleHabit: (item: TodayHabit) => actions.toggleHabit(item.habit, item.done),
    setHabitQuantity: actions.setHabitQuantity,
  };
}
