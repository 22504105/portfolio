import { and, asc, eq, gte, isNotNull, isNull, lte } from 'drizzle-orm';

import type { Day } from '@/domain/dates';
import { nextTaskOccurrence } from '@/domain/recurrence';
import { rescheduleFields, slotFields } from '@/domain/tasks';
import {
  subtaskInputSchema,
  taskInputSchema,
  taskPatchSchema,
  type SubtaskInput,
  type TaskInput,
  type TaskPatch,
} from '@/validation';

import { taskSubtasks, tasks } from '../schema';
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
export type Subtask = typeof taskSubtasks.$inferSelect;

/** Fields copied when a task is duplicated or its next occurrence is created. */
function copyable(task: Task): TaskInput {
  return {
    title: task.title,
    description: task.description,
    priority: task.priority,
    date: task.date,
    startAt: task.startAt,
    endAt: task.endAt,
    durationMinutes: task.durationMinutes,
    projectId: task.projectId,
    goalId: task.goalId,
    goalMilestoneId: task.goalMilestoneId,
    categoryId: task.categoryId,
    sortOrder: task.sortOrder,
  };
}

export function createTasksRepo(ctx: RepoContext) {
  const subtasks = createSubtasksRepo(ctx);

  const repo = {
    get(id: string) {
      return getSynced<Task>(ctx, tasks, id);
    },
    create(input: TaskInput): Task {
      const data = taskInputSchema.parse(input);
      // A recurring task is a series (SPEC §5.5): the first row starts the series id.
      if (data.rrule && !data.seriesId) data.seriesId = ctx.newId();
      return insertSynced<Task>(ctx, tasks, data);
    },
    update(id: string, patch: TaskPatch) {
      const data = taskPatchSchema.parse(patch);
      if (data.rrule) {
        const current = getSynced<Task>(ctx, tasks, id);
        if (current && !current.seriesId && !data.seriesId) data.seriesId = ctx.newId();
      }
      return updateSynced<Task>(ctx, tasks, id, data);
    },
    /**
     * Completes a task. For a recurring task the next occurrence is created (same series and rule,
     * COUNT decremented) and its id returned, so Undo can remove it again.
     */
    complete(id: string): { task: Task | undefined; nextId: string | null } {
      const task = updateSynced<Task>(ctx, tasks, id, {
        status: 'completed',
        completedAt: ctx.now(),
      });
      if (!task?.rrule || !task.date) return { task, nextId: null };
      const next = nextTaskOccurrence(task.rrule, task.date);
      if (!next) return { task, nextId: null };
      const moved = rescheduleFields(task, next.date);
      const created = insertSynced<Task>(ctx, tasks, {
        ...taskInputSchema.parse({ ...copyable(task), ...moved }),
        seriesId: task.seriesId ?? task.id,
        rrule: next.rrule,
      });
      for (const s of subtasks.list(task.id)) {
        subtasks.add({ taskId: created.id, title: s.title, sortOrder: s.sortOrder });
      }
      return { task, nextId: created.id };
    },
    /** Undo of complete; removes the occurrence that completing created. */
    reopen(id: string, createdNextId?: string | null) {
      if (createdNextId) softDeleteSynced(ctx, tasks, createdNextId);
      return updateSynced<Task>(ctx, tasks, id, { status: 'todo', completedAt: null });
    },
    setStatus(id: string, status: Task['status']) {
      if (status === 'completed') return repo.complete(id).task;
      return updateSynced<Task>(ctx, tasks, id, { status, completedAt: null });
    },
    remove(id: string) {
      return softDeleteSynced(ctx, tasks, id);
    },
    /** Undo of remove. */
    restore(id: string) {
      return restoreSynced<Task>(ctx, tasks, id);
    },
    /** Another day (keeps the time of day) or the Inbox (`null`). Returns the previous fields. */
    reschedule(id: string, date: Day | null) {
      const task = getSynced<Task>(ctx, tasks, id);
      if (!task) return undefined;
      const previous = { date: task.date, startAt: task.startAt, endAt: task.endAt };
      updateSynced<Task>(ctx, tasks, id, rescheduleFields(task, date));
      return previous;
    },
    /** Puts a task into a time slot (e.g. from the Inbox to 14:00 on a day). */
    setSlot(id: string, date: Day, time: string) {
      const task = getSynced<Task>(ctx, tasks, id);
      if (!task) return undefined;
      return updateSynced<Task>(ctx, tasks, id, slotFields(date, time, task.durationMinutes));
    },
    /** Restores scheduling fields saved by `reschedule` (Undo). */
    restoreSchedule(id: string, fields: Pick<Task, 'date' | 'startAt' | 'endAt'>) {
      return updateSynced<Task>(ctx, tasks, id, fields);
    },
    /** A to-do copy right after the original, with its subtasks (not completed). */
    duplicate(id: string): Task | undefined {
      const task = getSynced<Task>(ctx, tasks, id);
      if (!task) return undefined;
      const copy = insertSynced<Task>(ctx, tasks, {
        ...taskInputSchema.parse(copyable(task)),
        rrule: task.rrule,
        seriesId: task.rrule ? ctx.newId() : null,
        sortOrder: task.sortOrder + 1,
      });
      for (const s of subtasks.list(task.id)) {
        subtasks.add({ taskId: copy.id, title: s.title, sortOrder: s.sortOrder });
      }
      return copy;
    },
    /** Applies new positions after a drag (only rows that changed). */
    setSortOrders(rows: readonly { id: string; sortOrder: number }[]) {
      for (const row of rows) updateSynced<Task>(ctx, tasks, row.id, { sortOrder: row.sortOrder });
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
    /** Dated tasks between two days (inclusive), for the calendar. */
    listBetween(from: Day, to: Day): Task[] {
      return ctx.db
        .select()
        .from(tasks)
        .where(
          and(
            liveRows(ctx, tasks),
            isNotNull(tasks.date),
            gte(tasks.date, from),
            lte(tasks.date, to),
          ),
        )
        .orderBy(asc(tasks.date), asc(tasks.sortOrder))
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
  return repo;
}

export function createSubtasksRepo(ctx: RepoContext) {
  return {
    list(taskId: string): Subtask[] {
      return ctx.db
        .select()
        .from(taskSubtasks)
        .where(and(liveRows(ctx, taskSubtasks), eq(taskSubtasks.taskId, taskId)))
        .orderBy(asc(taskSubtasks.sortOrder), asc(taskSubtasks.createdAt))
        .all() as Subtask[];
    },
    add(input: SubtaskInput): Subtask {
      return insertSynced<Subtask>(ctx, taskSubtasks, subtaskInputSchema.parse(input));
    },
    rename(id: string, title: string) {
      return updateSynced<Subtask>(ctx, taskSubtasks, id, {
        title: subtaskInputSchema.shape.title.parse(title),
      });
    },
    setDone(id: string, done: boolean) {
      return updateSynced<Subtask>(ctx, taskSubtasks, id, { completedAt: done ? ctx.now() : null });
    },
    remove(id: string) {
      return softDeleteSynced(ctx, taskSubtasks, id);
    },
    restore(id: string) {
      return restoreSynced<Subtask>(ctx, taskSubtasks, id);
    },
    setSortOrders(rows: readonly { id: string; sortOrder: number }[]) {
      for (const row of rows) {
        updateSynced<Subtask>(ctx, taskSubtasks, row.id, { sortOrder: row.sortOrder });
      }
    },
  };
}
