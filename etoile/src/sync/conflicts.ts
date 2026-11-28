import { and, desc, eq, isNull } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import { syncConflicts, syncOutbox } from '@/db/schema';
import { SYNC_TABLES, type SyncTableName } from '@/db/syncTables';
import type { AppDb } from '@/db/types';

/**
 * Settings → Data → Sync conflicts (SPEC §5.4): versions that lost last-write-wins, and rows the
 * server rejected. The user can restore a lost version (it becomes the newest edit and syncs) or
 * dismiss it. Nothing here is deleted automatically.
 */
export type ConflictItem = {
  id: number;
  tableName: SyncTableName;
  rowId: string;
  detectedAt: string;
  /** Human label from the row: title / name / description, if any. */
  label: string | null;
  /** Set for rows the server refused (they can only be dismissed). */
  rejectedReason: string | null;
  row: Record<string, unknown>;
};

function parse(payload: string): { row: Record<string, unknown>; rejected: string | null } {
  const value = JSON.parse(payload) as Record<string, unknown>;
  if (typeof value.rejected === 'string' && value.row && typeof value.row === 'object') {
    return { row: value.row as Record<string, unknown>, rejected: value.rejected };
  }
  return { row: value, rejected: null };
}

export function listConflicts(db: AppDb): ConflictItem[] {
  return db
    .select()
    .from(syncConflicts)
    .where(isNull(syncConflicts.resolvedAt))
    .orderBy(desc(syncConflicts.detectedAt))
    .all()
    .filter((c) => c.tableName in SYNC_TABLES)
    .map((c) => {
      const { row, rejected } = parse(c.payload);
      const label = [row.title, row.name, row.description, row.date].find(
        (v): v is string => typeof v === 'string' && v.length > 0,
      );
      return {
        id: c.id,
        tableName: c.tableName as SyncTableName,
        rowId: c.rowId,
        detectedAt: c.detectedAt,
        label: label ?? null,
        rejectedReason: rejected,
        row,
      };
    });
}

export function dismissConflict(db: AppDb, id: number, now: string): void {
  db.update(syncConflicts).set({ resolvedAt: now }).where(eq(syncConflicts.id, id)).run();
}

/** Puts the lost version back as the newest local edit (it then wins and syncs). */
export function restoreConflict(db: AppDb, item: ConflictItem, now: string): void {
  if (item.rejectedReason) return;
  const table = SYNC_TABLES[item.tableName] as unknown as SQLiteTable & { id: SQLiteColumn };
  db.transaction((tx) => {
    const current = tx.select().from(table).where(eq(table.id, item.rowId)).get() as
      Record<string, unknown> | undefined;
    const row: Record<string, unknown> = {
      ...item.row,
      updatedAt: now,
      version: Math.max(Number(current?.version ?? 0), Number(item.row.version ?? 0)) + 1,
    };
    tx.insert(table).values(row).onConflictDoUpdate({ target: table.id, set: row }).run();
    tx.insert(syncOutbox)
      .values({
        tableName: item.tableName,
        rowId: item.rowId,
        op: row.deletedAt ? 'delete' : 'upsert',
        payload: JSON.stringify(row),
        createdAt: now,
      })
      .run();
    tx.update(syncConflicts)
      .set({ resolvedAt: now })
      .where(and(eq(syncConflicts.id, item.id), isNull(syncConflicts.resolvedAt)))
      .run();
  });
}
