import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * Local-only tables — never synced (SPEC §19.2). FTS5 tables for search live in migration 0002 (raw SQL, not in this schema).
 */

/** Ordered log of local mutations, written in the same transaction as the row (SPEC §5.4). */
export const syncOutbox = sqliteTable('sync_outbox', {
  seq: integer('seq').primaryKey({ autoIncrement: true }),
  tableName: text('table_name').notNull(),
  rowId: text('row_id').notNull(),
  op: text('op', { enum: ['upsert', 'delete'] }).notNull(),
  /** Full row snapshot as JSON (upserts are idempotent by id). */
  payload: text('payload').notNull(),
  createdAt: text('created_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
});

export const syncState = sqliteTable('sync_state', {
  tableName: text('table_name').primaryKey(),
  lastPulledAt: text('last_pulled_at'),
});

export const syncConflicts = sqliteTable('sync_conflicts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tableName: text('table_name').notNull(),
  rowId: text('row_id').notNull(),
  /** The losing version, as JSON. */
  payload: text('payload').notNull(),
  detectedAt: text('detected_at').notNull(),
  resolvedAt: text('resolved_at'),
});

export const scheduledNotifications = sqliteTable(
  'scheduled_notifications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    notificationId: text('notification_id').notNull(),
    fireAt: text('fire_at').notNull(),
  },
  (t) => [uniqueIndex('scheduled_notifications_notification_uq').on(t.notificationId)],
);

export const appMeta = sqliteTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
