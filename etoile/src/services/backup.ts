import { getTableColumns, isNull, sql } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { z } from 'zod';

import { migrations } from '@/db/migrations/bundle';
import * as s from '@/db/schema';
import type { AppDb } from '@/db/types';

/**
 * Local JSON backup and restore (SPEC §2.2 point 4, §17, §18 "Data"). Until cloud sync exists the
 * phone holds the only copy, so the backup contains every synced table of the current user's file.
 *
 * Restore is all-or-nothing: the file is validated first (format, schema version, known tables,
 * known columns, ids), then one transaction replaces the current data. The screen saves a backup
 * of the current data before calling `restoreBackup` (see `useBackup`).
 */

export const BACKUP_FORMAT = 'etoile-backup';
export const BACKUP_FORMAT_VERSION = 1;

/** Number of local migrations — a backup from a newer app (more migrations) is refused. */
export const SCHEMA_VERSION = migrations.journal.entries.length;

/** Synced tables in foreign-key order: parents before children (restore inserts in this order). */
export const BACKUP_TABLES = {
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

export type BackupTableName = keyof typeof BACKUP_TABLES;
const TABLE_NAMES = Object.keys(BACKUP_TABLES) as BackupTableName[];

/** Tables every valid backup has (written by every export, possibly empty). */
const REQUIRED_TABLES: BackupTableName[] = [
  'profiles',
  'user_preferences',
  'categories',
  'tasks',
  'events',
  'habits',
  'habit_logs',
  'daily_reflections',
];

type Row = Record<string, unknown>;

export type Backup = {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  tables: Partial<Record<BackupTableName, Row[]>>;
};

/** Every not-deleted row of every synced table (the file belongs to one user). */
export function exportBackup(db: AppDb, appVersion: string, now: string): Backup {
  const tables: Partial<Record<BackupTableName, Row[]>> = {};
  for (const name of TABLE_NAMES) {
    const table = BACKUP_TABLES[name] as SQLiteTable & { deletedAt: SQLiteColumn };
    tables[name] = db.select().from(table).where(isNull(table.deletedAt)).all() as Row[];
  }
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion,
    exportedAt: now,
    tables,
  };
}

export type BackupSummary = {
  exportedAt: string;
  appVersion: string;
  counts: Record<string, number>;
};

export type ValidationResult =
  | { ok: true; backup: Backup; summary: BackupSummary }
  | { ok: false; reason: 'notJson' | 'notBackup' | 'newerVersion' | 'invalid'; detail?: string };

const envelope = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.number().int(),
  schemaVersion: z.number().int().min(1),
  appVersion: z.string().max(40),
  exportedAt: z.string().max(40),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});

/** 50 MB of JSON text is far beyond any personal planner; refuse before parsing. */
const MAX_BYTES = 50 * 1024 * 1024;

/**
 * Checks a backup file before anything is touched: JSON, our format, not from a newer app, only
 * known tables and columns, every row has a string id, the required tables are present.
 */
export function validateBackup(text: string): ValidationResult {
  if (text.length > MAX_BYTES) return { ok: false, reason: 'invalid', detail: 'too large' };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'notJson' };
  }
  if (!json || typeof json !== 'object' || (json as Row).format !== BACKUP_FORMAT) {
    return { ok: false, reason: 'notBackup' };
  }
  const parsed = envelope.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'invalid', detail: 'envelope' };
  const data = parsed.data;
  if (data.formatVersion > BACKUP_FORMAT_VERSION || data.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, reason: 'newerVersion' };
  }

  const counts: Record<string, number> = {};
  for (const [name, rows] of Object.entries(data.tables)) {
    if (!(name in BACKUP_TABLES)) return { ok: false, reason: 'invalid', detail: `table ${name}` };
    const columns = new Set(Object.keys(getTableColumns(BACKUP_TABLES[name as BackupTableName])));
    const ids = new Set<string>();
    for (const row of rows) {
      if (typeof row.id !== 'string' || !row.id || ids.has(row.id)) {
        return { ok: false, reason: 'invalid', detail: `${name}.id` };
      }
      ids.add(row.id);
      for (const key of Object.keys(row)) {
        if (!columns.has(key)) return { ok: false, reason: 'invalid', detail: `${name}.${key}` };
      }
    }
    counts[name] = rows.length;
  }
  for (const name of REQUIRED_TABLES) {
    if (!data.tables[name]) return { ok: false, reason: 'invalid', detail: `missing ${name}` };
  }
  return {
    ok: true,
    backup: data as Backup,
    summary: { exportedAt: data.exportedAt, appVersion: data.appVersion, counts },
  };
}

/**
 * Replaces all data in the current file with the backup, in one transaction: delete children →
 * parents, insert parents → children, owner rewritten to the current user. Foreign keys are
 * checked at commit (`defer_foreign_keys`), and any error rolls everything back. The sync outbox
 * is cleared: the first sync after restore (Phase 6) pushes the restored rows as a whole.
 */
export function restoreBackup(db: AppDb, backup: Backup, userId: string): void {
  db.transaction((tx) => {
    tx.run(sql.raw('PRAGMA defer_foreign_keys = ON'));
    for (const name of [...TABLE_NAMES].reverse()) tx.delete(BACKUP_TABLES[name]).run();
    tx.delete(s.syncOutbox).run();
    for (const name of TABLE_NAMES) {
      const rows = backup.tables[name] ?? [];
      // Chunks keep each INSERT under SQLite's bound-parameter limit.
      for (let i = 0; i < rows.length; i += 50) {
        const chunk = rows.slice(i, i + 50).map((row) => ({ ...row, userId }));
        if (chunk.length)
          tx.insert(BACKUP_TABLES[name])
            .values(chunk as never)
            .run();
      }
    }
  });
}

/** File name for a backup made at `now`: etoile-backup-2026-11-28-1430.json */
export function backupFileName(now: Date, prefix = 'etoile-backup'): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(
    now.getHours(),
  )}${p(now.getMinutes())}.json`;
}
