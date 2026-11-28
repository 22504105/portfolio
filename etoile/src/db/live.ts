import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { addDays, type Day } from '@/domain/dates';

import { useDatabase } from './DatabaseProvider';
import type {
  Category,
  CategoryScope,
  Habit,
  HabitLog,
  HabitPause,
  Profile,
  Task,
} from './repositories';
import { categories, habitLogs, habitPauses, habits, profiles, tasks } from './schema';

/**
 * Reactive reads for screens (SPEC §4: `useLiveQuery`). Each hook re-renders when its table
 * changes, so a write through a repository updates every screen that shows the row — one source of
 * truth, never a copy. Writes still go only through repositories.
 */

export function useProfile(): Profile | undefined {
  const { db, userId } = useDatabase();
  const { data } = useLiveQuery(db.select().from(profiles).where(eq(profiles.userId, userId)), [
    userId,
  ]);
  return (data as Profile[] | undefined)?.[0];
}

/** Not-deleted tasks dated `day`. */
export function useTasksForDay(day: Day): Task[] | undefined {
  const { db, userId } = useDatabase();
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), isNull(tasks.deletedAt), eq(tasks.date, day)))
      .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt)),
    [userId, day],
  );
  return updatedAt ? (data as Task[]) : undefined;
}

/** Active (not archived, not deleted) habits. */
export function useActiveHabits(): Habit[] | undefined {
  const { db, userId } = useDatabase();
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(habits)
      .where(and(eq(habits.userId, userId), isNull(habits.deletedAt), isNull(habits.archivedAt)))
      .orderBy(asc(habits.createdAt)),
    [userId],
  );
  return updatedAt ? (data as Habit[]) : undefined;
}

/**
 * Habit logs from a week before `day` up to `day` — enough for "N times per week" on Today (the
 * week containing `day` never starts more than six days earlier).
 */
export function useRecentHabitLogs(day: Day): HabitLog[] | undefined {
  const { db, userId } = useDatabase();
  const from = addDays(day, -7);
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(habitLogs)
      .where(
        and(
          eq(habitLogs.userId, userId),
          isNull(habitLogs.deletedAt),
          gte(habitLogs.logDate, from),
          lte(habitLogs.logDate, day),
        ),
      ),
    [userId, from, day],
  );
  return updatedAt ? (data as HabitLog[]) : undefined;
}

/** Not-deleted categories of one scope, in display order. */
export function useCategories(scope: CategoryScope): Category[] | undefined {
  const { db, userId } = useDatabase();
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(categories)
      .where(
        and(
          eq(categories.userId, userId),
          isNull(categories.deletedAt),
          eq(categories.scope, scope),
        ),
      )
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
    [userId, scope],
  );
  return updatedAt ? (data as Category[]) : undefined;
}

export function useHabitPauses(): HabitPause[] | undefined {
  const { db, userId } = useDatabase();
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(habitPauses)
      .where(and(eq(habitPauses.userId, userId), isNull(habitPauses.deletedAt))),
    [userId],
  );
  return updatedAt ? (data as HabitPause[]) : undefined;
}
