import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

import * as s from './schema';

/**
 * Every synced table (SPEC §19.2) in foreign-key order: parents before children. Backups restore
 * and sync pulls in this order; the Supabase schema is generated from the same list.
 */
export const SYNC_TABLES = {
  categories: s.categories,
  tags: s.tags,
  profiles: s.profiles,
  user_preferences: s.userPreferences,
  notification_settings: s.notificationSettings,
  savings_goals: s.savingsGoals,
  goals: s.goals,
  goal_milestones: s.goalMilestones,
  projects: s.projects,
  project_milestones: s.projectMilestones,
  tasks: s.tasks,
  task_subtasks: s.taskSubtasks,
  events: s.events,
  event_exceptions: s.eventExceptions,
  reminders: s.reminders,
  notes: s.notes,
  note_tags: s.noteTags,
  journal_entries: s.journalEntries,
  journal_entry_tags: s.journalEntryTags,
  ideas: s.ideas,
  daily_reflections: s.dailyReflections,
  habits: s.habits,
  habit_pauses: s.habitPauses,
  habit_logs: s.habitLogs,
  recurring_transactions: s.recurringTransactions,
  transactions: s.transactions,
  budgets: s.budgets,
  savings_entries: s.savingsEntries,
  attachments: s.attachments,
} as const satisfies Record<string, SQLiteTable>;

export type SyncTableName = keyof typeof SYNC_TABLES;
export const SYNC_TABLE_NAMES = Object.keys(SYNC_TABLES) as SyncTableName[];
