import { and, eq, isNull, sql } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import { naturalId } from '@/domain/uuid';

import { syncOutbox } from '../schema';
import type { AppDb } from '../types';

/** Everything a repository needs, injected so tests control time and ids. */
export type RepoContext = {
  db: AppDb;
  userId: string;
  /** UTC ISO timestamp. */
  now: () => string;
  /** Client-generated UUID. */
  newId: () => string;
};

/** Any database handle that can run queries: the db itself or a transaction. */
export type Executor = Pick<AppDb, 'select' | 'insert' | 'update'>;

/** A table that has the common sync columns (SPEC §19.1). */
export type SyncTable = SQLiteTable & {
  id: SQLiteColumn;
  userId: SQLiteColumn;
  updatedAt: SQLiteColumn;
  deletedAt: SQLiteColumn;
  version: SQLiteColumn;
};

type Row = Record<string, unknown> & { id: string };

export function tableName(table: SQLiteTable): string {
  // Drizzle keeps the SQL name on a well-known symbol.
  return (table as unknown as Record<symbol, string>)[Symbol.for('drizzle:Name')];
}

function writeOutbox(
  tx: Executor,
  ctx: RepoContext,
  table: SQLiteTable,
  op: 'upsert' | 'delete',
  row: Row,
) {
  tx.insert(syncOutbox)
    .values({
      tableName: tableName(table),
      rowId: row.id,
      op,
      payload: JSON.stringify(row),
      createdAt: ctx.now(),
    })
    .run();
}

/**
 * Rows with a natural key get a deterministic id (D-041) so the same row created on two devices
 * merges on sync; if that id is already taken here (e.g. the category was renamed and a new one
 * reuses the old name), a random id is used instead.
 */
function pickId(tx: Executor, ctx: RepoContext, table: SyncTable, values: Record<string, unknown>) {
  const natural = naturalId(tableName(table), values, ctx.userId);
  if (natural) {
    const taken = tx.select({ id: table.id }).from(table).where(eq(table.id, natural)).get();
    if (!taken) return natural;
  }
  return ctx.newId();
}

function selectOwned(
  tx: Executor,
  ctx: RepoContext,
  table: SyncTable,
  id: string,
): Row | undefined {
  return tx
    .select()
    .from(table)
    .where(and(eq(table.id, id), eq(table.userId, ctx.userId)))
    .get() as Row | undefined;
}

/** The oldest possible timestamp: any real version of a row is newer. */
export const PLACEHOLDER_TIME = '1970-01-01T00:00:00.000Z';

/**
 * Creates the default row of a per-user singleton (profile, preferences) that a screen needs
 * before anything was saved. It is stamped with the epoch and is NOT queued for sync: on a device
 * that has just signed in, the account's real row from the server must replace it, never the
 * other way round. The first real `update` gives it a current timestamp and queues it.
 */
export function insertPlaceholder<T extends Row>(
  ctx: RepoContext,
  table: SyncTable,
  values: Record<string, unknown>,
): T {
  return ctx.db.transaction((tx) => {
    const id = pickId(tx, ctx, table, values);
    tx.insert(table)
      .values({
        ...values,
        id,
        userId: ctx.userId,
        createdAt: PLACEHOLDER_TIME,
        updatedAt: PLACEHOLDER_TIME,
        version: 1,
      })
      .run();
    return selectOwned(tx, ctx, table, id) as T;
  });
}

/**
 * Inserts a row with id, owner, timestamps and version 1, plus its outbox entry, in one
 * transaction (SPEC §5.4). Returns the stored row.
 */
export function insertSynced<T extends Row>(
  ctx: RepoContext,
  table: SyncTable,
  values: Record<string, unknown>,
): T {
  return ctx.db.transaction((tx) => {
    const now = ctx.now();
    const id = pickId(tx, ctx, table, values);
    tx.insert(table)
      .values({ ...values, id, userId: ctx.userId, createdAt: now, updatedAt: now, version: 1 })
      .run();
    const row = selectOwned(tx, ctx, table, id) as T;
    writeOutbox(tx, ctx, table, 'upsert', row);
    return row;
  });
}

/**
 * Updates an owned, not-deleted row: bumps `version`, sets `updated_at`, writes the outbox entry.
 * Returns the updated row, or undefined if the row does not exist for this user.
 */
export function updateSynced<T extends Row>(
  ctx: RepoContext,
  table: SyncTable,
  id: string,
  patch: Record<string, unknown>,
): T | undefined {
  return ctx.db.transaction((tx) => {
    const existing = selectOwned(tx, ctx, table, id);
    if (!existing || existing.deletedAt) return undefined;
    tx.update(table)
      .set({ ...patch, updatedAt: ctx.now(), version: sql`${table.version} + 1` })
      .where(and(eq(table.id, id), eq(table.userId, ctx.userId)))
      .run();
    const row = selectOwned(tx, ctx, table, id) as T;
    writeOutbox(tx, ctx, table, 'upsert', row);
    return row;
  });
}

/** Soft delete (tombstone): sets `deleted_at`, bumps version, writes a `delete` outbox entry. */
export function softDeleteSynced(ctx: RepoContext, table: SyncTable, id: string): boolean {
  return ctx.db.transaction((tx) => {
    const existing = selectOwned(tx, ctx, table, id);
    if (!existing || existing.deletedAt) return false;
    const now = ctx.now();
    tx.update(table)
      .set({ deletedAt: now, updatedAt: now, version: sql`${table.version} + 1` })
      .where(and(eq(table.id, id), eq(table.userId, ctx.userId)))
      .run();
    writeOutbox(tx, ctx, table, 'delete', selectOwned(tx, ctx, table, id) as Row);
    return true;
  });
}

/** Restores a soft-deleted row (Undo): clears `deleted_at`, bumps version, outbox upsert. */
export function restoreSynced<T extends Row>(
  ctx: RepoContext,
  table: SyncTable,
  id: string,
  patch: Record<string, unknown> = {},
): T | undefined {
  return ctx.db.transaction((tx) => {
    const existing = selectOwned(tx, ctx, table, id);
    if (!existing) return undefined;
    tx.update(table)
      .set({ ...patch, deletedAt: null, updatedAt: ctx.now(), version: sql`${table.version} + 1` })
      .where(and(eq(table.id, id), eq(table.userId, ctx.userId)))
      .run();
    const row = selectOwned(tx, ctx, table, id) as T;
    writeOutbox(tx, ctx, table, 'upsert', row);
    return row;
  });
}

/** Owned, not-deleted row by id. */
export function getSynced<T extends Row>(
  ctx: RepoContext,
  table: SyncTable,
  id: string,
): T | undefined {
  return ctx.db
    .select()
    .from(table)
    .where(and(eq(table.id, id), eq(table.userId, ctx.userId), isNull(table.deletedAt)))
    .get() as T | undefined;
}

/** WHERE clause for "owned by the current user and not deleted". */
export function liveRows(ctx: RepoContext, table: SyncTable) {
  return and(eq(table.userId, ctx.userId), isNull(table.deletedAt));
}
