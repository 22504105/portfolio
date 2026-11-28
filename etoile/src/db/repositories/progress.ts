import { and, asc, desc, eq, gte, isNotNull, isNull, lt, lte, ne } from 'drizzle-orm';

import type { Day } from '@/domain/dates';
import {
  dayString,
  goalInputSchema,
  goalMilestoneInputSchema,
  goalPatchSchema,
  type GoalInput,
  type GoalMilestoneInput,
} from '@/validation';

import { goalMilestones, goals, habitPauses, habits, tasks } from '../schema';
import {
  getSynced,
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
} from './base';

export type Goal = typeof goals.$inferSelect;
export type GoalMilestone = typeof goalMilestones.$inferSelect;
type TaskRow = typeof tasks.$inferSelect;
type HabitRow = typeof habits.$inferSelect;
type PauseRow = typeof habitPauses.$inferSelect;

/** Goals (SPEC §13.1): three progress methods, milestones, linked tasks, completed archive. */
export function createGoalsRepo(ctx: RepoContext) {
  const repo = {
    get(id: string) {
      return getSynced<Goal>(ctx, goals, id);
    },
    create(input: GoalInput): Goal {
      return insertSynced<Goal>(ctx, goals, goalInputSchema.parse(input));
    },
    update(id: string, patch: Partial<GoalInput>) {
      return updateSynced<Goal>(ctx, goals, id, goalPatchSchema.parse(patch));
    },
    /** Progress update for the manual and numeric methods. */
    setProgress(id: string, value: { manualPercent?: number; currentValue?: number }) {
      return updateSynced<Goal>(ctx, goals, id, goalPatchSchema.parse(value));
    },
    complete(id: string) {
      return updateSynced<Goal>(ctx, goals, id, { status: 'completed', completedAt: ctx.now() });
    },
    reopen(id: string) {
      return updateSynced<Goal>(ctx, goals, id, { status: 'active', completedAt: null });
    },
    archive(id: string) {
      return updateSynced<Goal>(ctx, goals, id, { status: 'archived' });
    },
    remove(id: string) {
      return softDeleteSynced(ctx, goals, id);
    },
    restore(id: string) {
      return restoreSynced<Goal>(ctx, goals, id);
    },
    /** Active goals by target date (no date last); or the completed / archived archive. */
    list(status: 'active' | 'done' = 'active'): Goal[] {
      const rows = ctx.db
        .select()
        .from(goals)
        .where(
          and(
            liveRows(ctx, goals),
            status === 'active' ? eq(goals.status, 'active') : ne(goals.status, 'active'),
          ),
        )
        .orderBy(status === 'active' ? asc(goals.targetDate) : desc(goals.completedAt))
        .all() as Goal[];
      return status === 'active'
        ? [...rows.filter((g) => g.targetDate), ...rows.filter((g) => !g.targetDate)]
        : rows;
    },
    /** Goals completed in a UTC interval (reviews). */
    completedBetween(fromIso: string, toIso: string): Goal[] {
      return ctx.db
        .select()
        .from(goals)
        .where(
          and(
            liveRows(ctx, goals),
            eq(goals.status, 'completed'),
            gte(goals.completedAt, fromIso),
            lt(goals.completedAt, toIso),
          ),
        )
        .all() as Goal[];
    },
    /** Tasks linked to the goal (ordinary task rows with `goal_id`). */
    tasks(goalId: string): TaskRow[] {
      return ctx.db
        .select()
        .from(tasks)
        .where(and(liveRows(ctx, tasks), eq(tasks.goalId, goalId)))
        .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt))
        .all() as TaskRow[];
    },
    /** Open tasks that are not linked to any goal yet (the "link a task" picker). */
    linkableTasks(): TaskRow[] {
      return ctx.db
        .select()
        .from(tasks)
        .where(
          and(
            liveRows(ctx, tasks),
            isNull(tasks.goalId),
            ne(tasks.status, 'completed'),
            ne(tasks.status, 'cancelled'),
          ),
        )
        .orderBy(desc(tasks.createdAt))
        .limit(100)
        .all() as TaskRow[];
    },
    linkTask(goalId: string, taskId: string) {
      return updateSynced<TaskRow>(ctx, tasks, taskId, { goalId });
    },
    unlinkTask(taskId: string) {
      return updateSynced<TaskRow>(ctx, tasks, taskId, { goalId: null, goalMilestoneId: null });
    },
  };
  return repo;
}

export function createGoalMilestonesRepo(ctx: RepoContext) {
  return {
    list(goalId: string): GoalMilestone[] {
      return ctx.db
        .select()
        .from(goalMilestones)
        .where(and(liveRows(ctx, goalMilestones), eq(goalMilestones.goalId, goalId)))
        .orderBy(asc(goalMilestones.sortOrder), asc(goalMilestones.createdAt))
        .all() as GoalMilestone[];
    },
    add(input: GoalMilestoneInput): GoalMilestone {
      return insertSynced<GoalMilestone>(
        ctx,
        goalMilestones,
        goalMilestoneInputSchema.parse(input),
      );
    },
    setDone(id: string, done: boolean) {
      return updateSynced<GoalMilestone>(ctx, goalMilestones, id, {
        completedAt: done ? ctx.now() : null,
      });
    },
    remove(id: string) {
      return softDeleteSynced(ctx, goalMilestones, id);
    },
    restore(id: string) {
      return restoreSynced<GoalMilestone>(ctx, goalMilestones, id);
    },
  };
}

/**
 * Habit pauses (SPEC §13.2): pausing opens a period from a day; resuming closes it the day before
 * resuming, so paused days are skipped by streaks and rates (never failures).
 */
export function createHabitPausesRepo(ctx: RepoContext) {
  const open = (habitId: string) =>
    ctx.db
      .select()
      .from(habitPauses)
      .where(
        and(
          liveRows(ctx, habitPauses),
          eq(habitPauses.habitId, habitId),
          isNull(habitPauses.endDate),
        ),
      )
      .get() as PauseRow | undefined;

  return {
    isPaused(habitId: string): boolean {
      return !!open(habitId);
    },
    pause(habitId: string, from: Day): PauseRow {
      const existing = open(habitId);
      if (existing) return existing;
      return insertSynced<PauseRow>(ctx, habitPauses, {
        habitId,
        startDate: dayString.parse(from),
        endDate: null,
      });
    },
    /** Ends the open pause; a pause that started today simply disappears. */
    resume(habitId: string, today: Day) {
      const existing = open(habitId);
      if (!existing) return;
      if (existing.startDate >= today) {
        softDeleteSynced(ctx, habitPauses, existing.id);
        return;
      }
      const d = new Date(`${today}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 1);
      updateSynced(ctx, habitPauses, existing.id, { endDate: d.toISOString().slice(0, 10) });
    },
    list(habitId: string): PauseRow[] {
      return ctx.db
        .select()
        .from(habitPauses)
        .where(and(liveRows(ctx, habitPauses), eq(habitPauses.habitId, habitId)))
        .orderBy(asc(habitPauses.startDate))
        .all() as PauseRow[];
    },
  };
}

/** Records for reviews that the other repositories do not already expose. */
export function createReviewsRepo(ctx: RepoContext) {
  return {
    /** Tasks completed in a UTC interval. */
    tasksCompletedBetween(fromIso: string, toIso: string): TaskRow[] {
      return ctx.db
        .select()
        .from(tasks)
        .where(
          and(
            liveRows(ctx, tasks),
            eq(tasks.status, 'completed'),
            isNotNull(tasks.completedAt),
            gte(tasks.completedAt, fromIso),
            lt(tasks.completedAt, toIso),
          ),
        )
        .orderBy(asc(tasks.completedAt))
        .all() as TaskRow[];
    },
    /** Habits that existed during the period (started on or before its end, not deleted). */
    habitsActiveIn(to: Day): HabitRow[] {
      return ctx.db
        .select()
        .from(habits)
        .where(and(liveRows(ctx, habits), lte(habits.startDate, to)))
        .orderBy(asc(habits.createdAt))
        .all() as HabitRow[];
    },
  };
}
