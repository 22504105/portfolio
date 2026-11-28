import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { day, syncColumns } from './common';
import { categories } from './core';
import { savingsGoals } from './finance';

export const GOAL_CATEGORIES = [
  'personal',
  'professional',
  'academic',
  'creative',
  'financial',
  'wellness',
] as const;

export const goals = sqliteTable(
  'goals',
  {
    ...syncColumns,
    name: text('name').notNull(),
    description: text('description'),
    category: text('category', { enum: GOAL_CATEGORIES }).notNull().default('personal'),
    startDate: day('start_date'),
    targetDate: day('target_date'),
    motivation: text('motivation'),
    progressMethod: text('progress_method', { enum: ['manual', 'numeric', 'milestones'] })
      .notNull()
      .default('manual'),
    manualPercent: integer('manual_percent'),
    currentValue: real('current_value'),
    targetValue: real('target_value'),
    unit: text('unit'),
    status: text('status', { enum: ['active', 'completed', 'archived'] })
      .notNull()
      .default('active'),
    savingsGoalId: text('savings_goal_id').references(() => savingsGoals.id),
    /** When the goal was marked completed (reviews, completed goals archive). */
    completedAt: text('completed_at'),
  },
  (t) => [
    index('goals_user_target_idx').on(t.userId, t.targetDate),
    index('goals_user_updated_idx').on(t.userId, t.updatedAt),
  ],
);

export const goalMilestones = sqliteTable(
  'goal_milestones',
  {
    ...syncColumns,
    goalId: text('goal_id')
      .notNull()
      .references(() => goals.id),
    title: text('title').notNull(),
    completedAt: text('completed_at'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('goal_milestones_goal_idx').on(t.goalId)],
);

export const HABIT_TRACKING = ['done', 'count', 'duration'] as const;
export const HABIT_FREQUENCY = ['daily', 'weekdays', 'times_per_week'] as const;

export const habits = sqliteTable(
  'habits',
  {
    ...syncColumns,
    name: text('name').notNull(),
    icon: text('icon'),
    color: text('color'),
    categoryId: text('category_id').references(() => categories.id),
    trackingType: text('tracking_type', { enum: HABIT_TRACKING }).notNull().default('done'),
    /** Target per occurrence for count/duration (duration in minutes). */
    targetQuantity: integer('target_quantity'),
    unit: text('unit'),
    frequencyType: text('frequency_type', { enum: HABIT_FREQUENCY }).notNull().default('daily'),
    /** Bit i set = JS day i (0 = Sunday … 6 = Saturday) is scheduled. */
    weekdays: integer('weekdays'),
    timesPerWeek: integer('times_per_week'),
    reminderTime: text('reminder_time'),
    startDate: day('start_date').notNull(),
    archivedAt: text('archived_at'),
  },
  (t) => [index('habits_user_updated_idx').on(t.userId, t.updatedAt)],
);

export const habitPauses = sqliteTable(
  'habit_pauses',
  {
    ...syncColumns,
    habitId: text('habit_id')
      .notNull()
      .references(() => habits.id),
    startDate: day('start_date').notNull(),
    /** Null = still paused. */
    endDate: day('end_date'),
  },
  (t) => [index('habit_pauses_habit_idx').on(t.habitId)],
);

export const habitLogs = sqliteTable(
  'habit_logs',
  {
    ...syncColumns,
    habitId: text('habit_id')
      .notNull()
      .references(() => habits.id),
    logDate: day('log_date').notNull(),
    quantity: integer('quantity').notNull().default(1),
  },
  (t) => [
    uniqueIndex('habit_logs_habit_date_uq').on(t.habitId, t.logDate),
    index('habit_logs_user_updated_idx').on(t.userId, t.updatedAt),
  ],
);
