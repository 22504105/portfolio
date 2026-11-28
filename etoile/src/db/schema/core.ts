import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { flag, syncColumns } from './common';

export const profiles = sqliteTable(
  'profiles',
  {
    ...syncColumns,
    displayName: text('display_name').notNull().default(''),
    avatarAttachmentId: text('avatar_attachment_id'),
  },
  (t) => [uniqueIndex('profiles_user_uq').on(t.userId)],
);

/** One row per user (SPEC §19.2, §18). JSON columns are validated by Zod in the repository. */
export const userPreferences = sqliteTable(
  'user_preferences',
  {
    ...syncColumns,
    language: text('language'), // 'en' | 'ru' | null = device language
    currency: text('currency').notNull().default('EUR'),
    dateFormat: text('date_format').notNull().default('locale'),
    timeFormat: text('time_format').notNull().default('24h'), // '24h' | '12h'
    /** First day of week, JS day number: 0 = Sunday … 6 = Saturday. */
    weekStart: integer('week_start').notNull().default(1),
    timezoneMode: text('timezone_mode').notNull().default('device'), // 'device' | 'fixed'
    fixedTimezone: text('fixed_timezone'),
    plannerStart: text('planner_start').notNull().default('06:00'),
    plannerEnd: text('planner_end').notNull().default('23:00'),
    defaultEventMinutes: integer('default_event_minutes').notNull().default(60),
    defaultTaskPriority: text('default_task_priority').notNull().default('medium'),
    defaultReminders: text('default_reminders').notNull().default('[]'), // JSON number[] (minutes)
    theme: text('theme').notNull().default('system'), // 'system' | 'light' | 'dark'
    dashboardLayout: text('dashboard_layout').notNull().default('[]'), // JSON
    hideAmounts: flag('hide_amounts').notNull().default(false),
    hideJournalPreviews: flag('hide_journal_previews').notNull().default(false),
    appLock: flag('app_lock').notNull().default(false),
    journalLock: flag('journal_lock').notNull().default(false),
    financeLock: flag('finance_lock').notNull().default(false),
    lockTimeout: integer('lock_timeout').notNull().default(60), // seconds in background
    quietHoursStart: text('quiet_hours_start'),
    quietHoursEnd: text('quiet_hours_end'),
    notificationPrivacy: flag('notification_privacy').notNull().default(true),
    interests: text('interests').notNull().default('[]'), // JSON string[]
    onboardedAt: text('onboarded_at'),
  },
  (t) => [uniqueIndex('user_preferences_user_uq').on(t.userId)],
);

export const notificationSettings = sqliteTable(
  'notification_settings',
  {
    ...syncColumns,
    category: text('category').notNull(),
    enabled: flag('enabled').notNull().default(true),
    time: text('time'),
  },
  (t) => [uniqueIndex('notification_settings_user_category_uq').on(t.userId, t.category)],
);

export const CATEGORY_SCOPES = [
  'project',
  'task',
  'event',
  'habit',
  'idea',
  'income',
  'expense',
] as const;

export const categories = sqliteTable(
  'categories',
  {
    ...syncColumns,
    scope: text('scope', { enum: CATEGORY_SCOPES }).notNull(),
    name: text('name').notNull(),
    color: text('color'),
    icon: text('icon'),
    isDefault: flag('is_default').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    uniqueIndex('categories_user_scope_name_uq').on(t.userId, t.scope, t.name),
    index('categories_user_updated_idx').on(t.userId, t.updatedAt),
  ],
);

export const tags = sqliteTable('tags', { ...syncColumns, name: text('name').notNull() }, (t) => [
  uniqueIndex('tags_user_name_uq').on(t.userId, t.name),
]);
