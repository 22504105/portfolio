import { and, asc, eq, isNull } from 'drizzle-orm';

import { taskInputSchema, taskPatchSchema, type TaskInput, type TaskPatch } from '@/validation';

import { tasks } from '../schema';
import {
  getSynced,
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
} from './base';

export type Task = typeof tasks.$inferSelect;

export function createTasksRepo(ctx: RepoContext) {
  return {
    get(id: string) {
      return getSynced<Task>(ctx, tasks, id);
    },
    create(input: TaskInput): Task {
      return insertSynced<Task>(ctx, tasks, taskInputSchema.parse(input));
    },
    update(id: string, patch: TaskPatch) {
      return updateSynced<Task>(ctx, tasks, id, taskPatchSchema.parse(patch));
    },
    complete(id: string) {
      return updateSynced<Task>(ctx, tasks, id, { status: 'completed', completedAt: ctx.now() });
    },
    /** Undo of complete. */
    reopen(id: string) {
      return updateSynced<Task>(ctx, tasks, id, { status: 'todo', completedAt: null });
    },
    remove(id: string) {
      return softDeleteSynced(ctx, tasks, id);
    },
    /** Undo of remove. */
    restore(id: string) {
      return restoreSynced<Task>(ctx, tasks, id);
    },
    /** Tasks planned for a day, in manual order. */
    listForDay(day: string): Task[] {
      return ctx.db
        .select()
        .from(tasks)
        .where(and(liveRows(ctx, tasks), eq(tasks.date, day)))
        .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt))
        .all() as Task[];
    },
    /** Tasks without a date (SPEC §11.3). */
    listInbox(): Task[] {
      return ctx.db
        .select()
        .from(tasks)
        .where(and(liveRows(ctx, tasks), isNull(tasks.date)))
        .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt))
        .all() as Task[];
    },
  };
}
