import { and, asc, eq, gte, isNotNull, isNull, lte } from 'drizzle-orm';

import {
  habitInputSchema,
  habitLogInputSchema,
  habitPatchSchema,
  type HabitInput,
  type HabitLogInput,
  type HabitPatch,
} from '@/validation';

import { habitLogs, habitPauses, habits } from '../schema';
import {
  getSynced,
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
} from './base';

export type Habit = typeof habits.$inferSelect;
export type HabitLog = typeof habitLogs.$inferSelect;
export type HabitPause = typeof habitPauses.$inferSelect;

export function createHabitsRepo(ctx: RepoContext) {
  return {
    get(id: string) {
      return getSynced<Habit>(ctx, habits, id);
    },
    create(input: HabitInput): Habit {
      return insertSynced<Habit>(ctx, habits, habitInputSchema.parse(input));
    },
    update(id: string, patch: HabitPatch) {
      return updateSynced<Habit>(ctx, habits, id, habitPatchSchema.parse(patch));
    },
    archive(id: string) {
      return updateSynced<Habit>(ctx, habits, id, { archivedAt: ctx.now() });
    },
    unarchive(id: string) {
      return updateSynced<Habit>(ctx, habits, id, { archivedAt: null });
    },
    remove(id: string) {
      return softDeleteSynced(ctx, habits, id);
    },
    restore(id: string) {
      return restoreSynced<Habit>(ctx, habits, id);
    },
    listArchived(): Habit[] {
      return ctx.db
        .select()
        .from(habits)
        .where(and(liveRows(ctx, habits), isNotNull(habits.archivedAt)))
        .orderBy(asc(habits.name))
        .all() as Habit[];
    },
    /** Active (not archived, not deleted) habits in creation order. */
    listActive(): Habit[] {
      return ctx.db
        .select()
        .from(habits)
        .where(and(liveRows(ctx, habits), isNull(habits.archivedAt)))
        .orderBy(asc(habits.createdAt))
        .all() as Habit[];
    },
    listPauses(habitId: string): HabitPause[] {
      return ctx.db
        .select()
        .from(habitPauses)
        .where(and(liveRows(ctx, habitPauses), eq(habitPauses.habitId, habitId)))
        .all() as HabitPause[];
    },
  };
}

export function createHabitLogsRepo(ctx: RepoContext) {
  const findAny = (habitId: string, logDate: string) =>
    ctx.db
      .select()
      .from(habitLogs)
      .where(
        and(
          eq(habitLogs.userId, ctx.userId),
          eq(habitLogs.habitId, habitId),
          eq(habitLogs.logDate, logDate),
        ),
      )
      .get() as HabitLog | undefined;

  return {
    /**
     * Records the quantity for a habit on a day (one row per habit and day). A previously
     * removed log for that day is restored rather than duplicated (unique habit + day).
     */
    set(input: HabitLogInput): HabitLog {
      const data = habitLogInputSchema.parse(input);
      const existing = findAny(data.habitId, data.logDate);
      if (!existing) return insertSynced<HabitLog>(ctx, habitLogs, data);
      if (existing.deletedAt) {
        return restoreSynced<HabitLog>(ctx, habitLogs, existing.id, { quantity: data.quantity })!;
      }
      return updateSynced<HabitLog>(ctx, habitLogs, existing.id, { quantity: data.quantity })!;
    },
    /** Undo / un-complete: tombstones the day's log. */
    clear(habitId: string, logDate: string): boolean {
      const existing = findAny(habitId, logDate);
      return existing ? softDeleteSynced(ctx, habitLogs, existing.id) : false;
    },
    listForHabit(habitId: string, from: string, to: string): HabitLog[] {
      return ctx.db
        .select()
        .from(habitLogs)
        .where(
          and(
            liveRows(ctx, habitLogs),
            eq(habitLogs.habitId, habitId),
            gte(habitLogs.logDate, from),
            lte(habitLogs.logDate, to),
          ),
        )
        .orderBy(asc(habitLogs.logDate))
        .all() as HabitLog[];
    },
    listForDay(logDate: string): HabitLog[] {
      return ctx.db
        .select()
        .from(habitLogs)
        .where(and(liveRows(ctx, habitLogs), eq(habitLogs.logDate, logDate)))
        .all() as HabitLog[];
    },
  };
}
