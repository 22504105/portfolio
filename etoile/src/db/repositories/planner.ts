import { and, asc, desc, eq, gte, isNotNull, lte, notInArray } from 'drizzle-orm';

import type { Day } from '@/domain/dates';
import { reflectionInputSchema, type ReflectionInput } from '@/validation';

import { dailyReflections, goals, projects } from '../schema';
import {
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
} from './base';

export type Reflection = typeof dailyReflections.$inferSelect;

/** Daily reflections (SPEC §11.4): one row per user and day. */
export function createReflectionsRepo(ctx: RepoContext) {
  const findAny = (date: Day) =>
    ctx.db
      .select()
      .from(dailyReflections)
      .where(and(eq(dailyReflections.userId, ctx.userId), eq(dailyReflections.date, date)))
      .get() as Reflection | undefined;

  return {
    get(date: Day): Reflection | undefined {
      const row = findAny(date);
      return row && !row.deletedAt ? row : undefined;
    },
    /** Saves the day's reflection (creates, updates or revives the day's row). */
    save(date: Day, input: ReflectionInput): Reflection {
      const data = reflectionInputSchema.parse(input);
      const existing = findAny(date);
      if (!existing) return insertSynced<Reflection>(ctx, dailyReflections, { date, ...data });
      if (existing.deletedAt) {
        return restoreSynced<Reflection>(ctx, dailyReflections, existing.id, data)!;
      }
      return updateSynced<Reflection>(ctx, dailyReflections, existing.id, data)!;
    },
    remove(date: Day) {
      const existing = findAny(date);
      return existing ? softDeleteSynced(ctx, dailyReflections, existing.id) : false;
    },
    /** Newest first, for browsing previous reflections. */
    listRecent(limit = 60): Reflection[] {
      return ctx.db
        .select()
        .from(dailyReflections)
        .where(liveRows(ctx, dailyReflections))
        .orderBy(desc(dailyReflections.date))
        .limit(limit)
        .all() as Reflection[];
    },
  };
}

export type Deadline = {
  kind: 'project' | 'goal';
  id: string;
  title: string;
  date: Day;
};

/**
 * Project deadlines and goal target dates in a date range, queried from their own tables (SPEC
 * §11.1: nothing is copied). Finished projects and goals are left out. Both tables are empty
 * until Phases 3–4; the calendar is already wired to them.
 */
export function createDeadlinesRepo(ctx: RepoContext) {
  return {
    listBetween(from: Day, to: Day): Deadline[] {
      const projectRows = ctx.db
        .select({ id: projects.id, title: projects.name, date: projects.deadline })
        .from(projects)
        .where(
          and(
            liveRows(ctx, projects),
            isNotNull(projects.deadline),
            gte(projects.deadline, from),
            lte(projects.deadline, to),
            notInArray(projects.status, ['completed', 'archived']),
          ),
        )
        .orderBy(asc(projects.deadline))
        .all();
      const goalRows = ctx.db
        .select({ id: goals.id, title: goals.name, date: goals.targetDate })
        .from(goals)
        .where(
          and(
            liveRows(ctx, goals),
            isNotNull(goals.targetDate),
            gte(goals.targetDate, from),
            lte(goals.targetDate, to),
            eq(goals.status, 'active'),
          ),
        )
        .orderBy(asc(goals.targetDate))
        .all();
      return [
        ...projectRows.map((r) => ({
          kind: 'project' as const,
          id: r.id,
          title: r.title,
          date: r.date!,
        })),
        ...goalRows.map((r) => ({
          kind: 'goal' as const,
          id: r.id,
          title: r.title,
          date: r.date!,
        })),
      ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    },
  };
}
