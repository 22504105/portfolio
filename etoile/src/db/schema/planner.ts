import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { day, flag, syncColumns } from './common';
import { categories } from './core';
import { goalMilestones, goals } from './progress';
import { projects } from './studio';

export const TASK_STATUSES = ['todo', 'in_progress', 'completed', 'cancelled'] as const;
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

export const tasks = sqliteTable(
  'tasks',
  {
    ...syncColumns,
    title: text('title').notNull(),
    description: text('description'),
    status: text('status', { enum: TASK_STATUSES }).notNull().default('todo'),
    priority: text('priority', { enum: PRIORITIES }).notNull().default('medium'),
    /** `YYYY-MM-DD`; null = inbox (SPEC §11.3). */
    date: day('date'),
    startAt: text('start_at'),
    endAt: text('end_at'),
    durationMinutes: integer('duration_minutes'),
    projectId: text('project_id').references(() => projects.id),
    goalId: text('goal_id').references(() => goals.id),
    goalMilestoneId: text('goal_milestone_id').references(() => goalMilestones.id),
    categoryId: text('category_id').references(() => categories.id),
    /** Recurring task series: only the next occurrence exists as a row (SPEC §5.5). */
    seriesId: text('series_id'),
    rrule: text('rrule'),
    sortOrder: integer('sort_order').notNull().default(0),
    completedAt: text('completed_at'),
  },
  (t) => [
    index('tasks_user_date_idx').on(t.userId, t.date),
    index('tasks_user_project_idx').on(t.userId, t.projectId),
    index('tasks_user_updated_idx').on(t.userId, t.updatedAt),
    index('tasks_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
);

export const taskSubtasks = sqliteTable(
  'task_subtasks',
  {
    ...syncColumns,
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id),
    title: text('title').notNull(),
    completedAt: text('completed_at'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('task_subtasks_task_idx').on(t.taskId)],
);

export const events = sqliteTable(
  'events',
  {
    ...syncColumns,
    title: text('title').notNull(),
    description: text('description'),
    location: text('location'),
    allDay: flag('all_day').notNull().default(false),
    startAt: text('start_at').notNull(),
    endAt: text('end_at').notNull(),
    /** IANA time zone; recurrence is expanded in it (SPEC §5.5). */
    timezone: text('timezone').notNull(),
    categoryId: text('category_id').references(() => categories.id),
    color: text('color'),
    rrule: text('rrule'),
  },
  (t) => [
    index('events_user_start_idx').on(t.userId, t.startAt),
    index('events_user_updated_idx').on(t.userId, t.updatedAt),
    index('events_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
);

export const eventExceptions = sqliteTable(
  'event_exceptions',
  {
    ...syncColumns,
    eventId: text('event_id')
      .notNull()
      .references(() => events.id),
    originalStartAt: text('original_start_at').notNull(),
    isCancelled: flag('is_cancelled').notNull().default(false),
    title: text('title'),
    startAt: text('start_at'),
    endAt: text('end_at'),
    location: text('location'),
    description: text('description'),
  },
  (t) => [uniqueIndex('event_exceptions_event_original_uq').on(t.eventId, t.originalStartAt)],
);

/** Polymorphic (entity_type, entity_id), validated in repositories (SPEC §19.2). */
export const reminders = sqliteTable(
  'reminders',
  {
    ...syncColumns,
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    offsetMinutes: integer('offset_minutes'),
    remindAt: text('remind_at'),
  },
  (t) => [index('reminders_entity_idx').on(t.entityType, t.entityId)],
);

export const dailyReflections = sqliteTable(
  'daily_reflections',
  {
    ...syncColumns,
    date: day('date').notNull(),
    mood: integer('mood'), // 1..5 (Heavy … Radiant)
    energy: integer('energy'), // 1..5
    achievements: text('achievements'),
    challenges: text('challenges'),
    gratitude: text('gratitude'),
    notes: text('notes'),
  },
  (t) => [uniqueIndex('daily_reflections_user_date_uq').on(t.userId, t.date)],
);
