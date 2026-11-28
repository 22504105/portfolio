import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import { syncConflicts, syncOutbox, syncState } from '@/db/schema';
import { SYNC_TABLES, SYNC_TABLE_NAMES, type SyncTableName } from '@/db/syncTables';
import type { AppDb } from '@/db/types';

import { fromRemote, toRemote } from './columns';

/**
 * Sync engine (SPEC §5.4). Push: outbox entries, collapsed to the current row, upserted per table;
 * entries are removed only after the server confirmed them, so retries never lose or duplicate
 * anything. Pull: per table, rows with `server_updated_at` after the stored cursor, applied in one
 * transaction per page. Conflicts: last-write-wins by `updated_at`; when a remote row would
 * overwrite a local row that is still dirty (or the server kept a newer version than the one we
 * pushed) the losing local version goes to `sync_conflicts` — for notes and journal entries a
 * visible "conflict copy" is created instead. Tombstones sync like any other change.
 *
 * The network is behind `RemoteApi`, so this file is pure logic over SQLite and is tested with an
 * in-memory server that implements the same rules as the Supabase trigger.
 */

export type RemoteRow = Record<string, unknown> & { id: string; updated_at: string };

export interface RemoteApi {
  /** Upserts by id; returns the rows as stored on the server (the winner after LWW). */
  upsert(table: SyncTableName, rows: Record<string, unknown>[]): Promise<RemoteRow[]>;
  /** Rows with server_updated_at > since (null = all), oldest first, at most `limit`. */
  pull(table: SyncTableName, since: string | null, limit: number): Promise<RemoteRow[]>;
}

/** A failure the engine can classify: retryable (network, 5xx, timeouts) or not (4xx, RLS). */
export class RemoteError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'RemoteError';
  }
}

export type SyncContext = {
  db: AppDb;
  remote: RemoteApi;
  now: () => string;
  newId: () => string;
  /** Title of a conflict copy, e.g. "Lecture notes (conflict copy)". */
  conflictCopyTitle: (title: string) => string;
};

export type SyncResult = {
  pushed: number;
  pulled: number;
  conflicts: number;
  rejected: number;
  /** Set when push stopped on a retryable error; the outbox is kept for the next attempt. */
  error: string | null;
};

const PAGE = 500;
const PUSH_CHUNK = 200;
/** Re-read a short window before the cursor: rows committed late are not missed (idempotent). */
const PULL_OVERLAP_MS = 2000;

type Row = Record<string, unknown> & { id: string; updatedAt: string };
type AnyTable = SQLiteTable & { id: SQLiteColumn };

const table = (name: SyncTableName) => SYNC_TABLES[name] as unknown as AnyTable;

function readRow(db: AppDb, name: SyncTableName, id: string): Row | undefined {
  const t = table(name);
  return db.select().from(t).where(eq(t.id, id)).get() as Row | undefined;
}

/** Writes a row exactly as given (no outbox): used for rows that came from the server. */
function writeRaw(db: AppDb, name: SyncTableName, row: Record<string, unknown>) {
  const t = table(name);
  db.insert(t).values(row).onConflictDoUpdate({ target: t.id, set: row }).run();
}

function isDirty(db: AppDb, name: SyncTableName, id: string): boolean {
  return !!db
    .select({ seq: syncOutbox.seq })
    .from(syncOutbox)
    .where(and(eq(syncOutbox.tableName, name), eq(syncOutbox.rowId, id)))
    .get();
}

function dropOutbox(db: AppDb, name: SyncTableName, id: string) {
  db.delete(syncOutbox)
    .where(and(eq(syncOutbox.tableName, name), eq(syncOutbox.rowId, id)))
    .run();
}

function enqueue(ctx: SyncContext, name: SyncTableName, row: Row) {
  ctx.db
    .insert(syncOutbox)
    .values({
      tableName: name,
      rowId: row.id,
      op: row.deletedAt ? 'delete' : 'upsert',
      payload: JSON.stringify(row),
      createdAt: ctx.now(),
    })
    .run();
}

/**
 * The local version lost: notes and journal entries get a visible copy (new id, synced like any
 * row); everything else is kept in `sync_conflicts` for Settings → Data.
 */
function keepLoser(ctx: SyncContext, name: SyncTableName, loser: Row) {
  if ((name === 'notes' || name === 'journal_entries') && !loser.deletedAt) {
    const now = ctx.now();
    const copy: Row = {
      ...loser,
      id: ctx.newId(),
      title: ctx.conflictCopyTitle(String(loser.title ?? '')),
      createdAt: now,
      updatedAt: now,
      version: 1,
      ...(name === 'notes' ? { pinned: false } : {}),
    };
    writeRaw(ctx.db, name, copy);
    enqueue(ctx, name, copy);
    return;
  }
  ctx.db
    .insert(syncConflicts)
    .values({
      tableName: name,
      rowId: loser.id,
      payload: JSON.stringify(loser),
      detectedAt: ctx.now(),
    })
    .run();
}

/* ------------------------------------------------------------------------------------------- */

export async function push(
  ctx: SyncContext,
): Promise<{ pushed: number; conflicts: number; rejected: number; error: string | null }> {
  const entries = ctx.db.select().from(syncOutbox).orderBy(asc(syncOutbox.seq)).limit(2000).all();
  if (!entries.length) return { pushed: 0, conflicts: 0, rejected: 0, error: null };
  const maxSeq = entries[entries.length - 1].seq;

  // Collapse to one current row per (table, id): later edits supersede earlier ones.
  const byTable = new Map<SyncTableName, Map<string, Row>>();
  for (const e of entries) {
    const name = e.tableName as SyncTableName;
    if (!(name in SYNC_TABLES)) continue;
    const current = readRow(ctx.db, name, e.rowId) ?? (JSON.parse(e.payload) as Row);
    if (!byTable.has(name)) byTable.set(name, new Map());
    byTable.get(name)!.set(e.rowId, current);
  }

  let pushed = 0;
  let conflicts = 0;
  let rejected = 0;
  const done = new Set<string>();
  const markDone = (name: string, id: string) => done.add(`${name}\u0000${id}`);

  const applyReturned = (name: SyncTableName, sent: Row[], stored: RemoteRow[]) => {
    const storedById = new Map(stored.map((r) => [r.id, r]));
    ctx.db.transaction(() => {
      for (const local of sent) {
        const server = storedById.get(local.id);
        markDone(name, local.id);
        pushed++;
        if (!server) continue;
        const winner = fromRemote(name, server) as Row;
        if (winner.updatedAt > local.updatedAt) {
          // The server already had a newer version (another device): ours lost.
          const now = readRow(ctx.db, name, local.id);
          keepLoser(ctx, name, now ?? local);
          writeRaw(ctx.db, name, winner);
          conflicts++;
        }
      }
    });
  };

  for (const name of SYNC_TABLE_NAMES) {
    const rows = [...(byTable.get(name)?.values() ?? [])];
    for (let i = 0; i < rows.length; i += PUSH_CHUNK) {
      const chunk = rows.slice(i, i + PUSH_CHUNK);
      try {
        const stored = await ctx.remote.upsert(
          name,
          chunk.map((r) => toRemote(name, r)),
        );
        applyReturned(name, chunk, stored);
      } catch (error) {
        const e = error instanceof RemoteError ? error : new RemoteError(String(error), true);
        if (e.retryable) {
          finishPush(ctx, maxSeq, done, e.message);
          return { pushed, conflicts, rejected, error: e.message };
        }
        // A permanent error: find the offending rows one by one so one bad row never blocks sync.
        for (const row of chunk) {
          try {
            const stored = await ctx.remote.upsert(name, [toRemote(name, row)]);
            applyReturned(name, [row], stored);
          } catch (single) {
            const s =
              single instanceof RemoteError ? single : new RemoteError(String(single), true);
            if (s.retryable) {
              finishPush(ctx, maxSeq, done, s.message);
              return { pushed, conflicts, rejected, error: s.message };
            }
            ctx.db
              .insert(syncConflicts)
              .values({
                tableName: name,
                rowId: row.id,
                payload: JSON.stringify({ rejected: s.message, row }),
                detectedAt: ctx.now(),
              })
              .run();
            markDone(name, row.id);
            rejected++;
          }
        }
      }
    }
  }
  finishPush(ctx, maxSeq, done, null);
  return { pushed, conflicts, rejected, error: null };
}

/** Removes confirmed entries (only those read for this push); counts an attempt on the rest. */
function finishPush(ctx: SyncContext, maxSeq: number, done: Set<string>, error: string | null) {
  ctx.db.transaction((tx) => {
    const read = tx.select().from(syncOutbox).where(lte(syncOutbox.seq, maxSeq)).all();
    const confirmed = read
      .filter((e) => done.has(`${e.tableName}\u0000${e.rowId}`))
      .map((e) => e.seq);
    for (let i = 0; i < confirmed.length; i += 500) {
      tx.delete(syncOutbox)
        .where(inArray(syncOutbox.seq, confirmed.slice(i, i + 500)))
        .run();
    }
    if (error) {
      tx.update(syncOutbox)
        .set({ attempts: sql`${syncOutbox.attempts} + 1`, lastError: error.slice(0, 500) })
        .where(lte(syncOutbox.seq, maxSeq))
        .run();
    }
  });
}

/* ------------------------------------------------------------------------------------------- */

export async function pull(ctx: SyncContext): Promise<{ pulled: number; conflicts: number }> {
  let pulled = 0;
  let conflicts = 0;
  for (const name of SYNC_TABLE_NAMES) {
    let cursor =
      ctx.db.select().from(syncState).where(eq(syncState.tableName, name)).get()?.lastPulledAt ??
      null;
    for (;;) {
      const since = cursor
        ? new Date(new Date(cursor).getTime() - PULL_OVERLAP_MS).toISOString()
        : null;
      const rows = await ctx.remote.pull(name, since, PAGE);
      let newest = cursor;
      ctx.db.transaction(() => {
        for (const remote of rows) {
          const r = applyRemote(ctx, name, remote);
          pulled += r.applied ? 1 : 0;
          conflicts += r.conflict ? 1 : 0;
          const at = new Date(String(remote.server_updated_at)).toISOString();
          if (!newest || at > newest) newest = at;
        }
        if (newest && newest !== cursor) {
          ctx.db
            .insert(syncState)
            .values({ tableName: name, lastPulledAt: newest })
            .onConflictDoUpdate({ target: syncState.tableName, set: { lastPulledAt: newest } })
            .run();
        }
      });
      // A full page that moved the cursor means there may be more.
      if (rows.length < PAGE || newest === cursor) break;
      cursor = newest;
    }
  }
  return { pulled, conflicts };
}

function applyRemote(
  ctx: SyncContext,
  name: SyncTableName,
  remoteRow: RemoteRow,
): { applied: boolean; conflict: boolean } {
  const remote = fromRemote(name, remoteRow) as Row;
  const local = readRow(ctx.db, name, remote.id);
  if (!local) {
    try {
      writeRaw(ctx.db, name, remote);
      return { applied: true, conflict: false };
    } catch {
      // A local row with the same natural key but another id (data from before D-041):
      // keep both visible to the user instead of failing the whole pull.
      keepLoser(ctx, name, remote);
      return { applied: false, conflict: true };
    }
  }
  if (local.updatedAt === remote.updatedAt && local.version === remote.version) {
    return { applied: false, conflict: false };
  }
  const dirty = isDirty(ctx.db, name, remote.id);
  if (remote.updatedAt >= local.updatedAt) {
    if (dirty) {
      keepLoser(ctx, name, local);
      dropOutbox(ctx.db, name, remote.id);
    }
    writeRaw(ctx.db, name, remote);
    return { applied: true, conflict: dirty };
  }
  // Local is newer: it wins; make sure the server gets it.
  if (!dirty) enqueue(ctx, name, local);
  return { applied: false, conflict: false };
}

/* ------------------------------------------------------------------------------------------- */

/** One full cycle: push first (so our edits reach the server), then pull everything newer. */
export async function syncOnce(ctx: SyncContext): Promise<SyncResult> {
  const p = await push(ctx);
  if (p.error) return { ...p, pulled: 0 };
  const q = await pull(ctx);
  // Pull may have queued rows (local newer, conflict copies): push them in the same cycle.
  const again = await push(ctx);
  return {
    pushed: p.pushed + again.pushed,
    pulled: q.pulled,
    conflicts: p.conflicts + q.conflicts + again.conflicts,
    rejected: p.rejected + again.rejected,
    error: again.error,
  };
}

/** Delay before the next retry after `attempts` failures: 2 s, 4 s, 8 s … capped at 5 minutes. */
export function backoffMs(attempts: number): number {
  return Math.min(5 * 60_000, 2000 * 2 ** Math.max(0, attempts - 1));
}

/** Marks every row of every synced table dirty (guest → account, first full push). */
export function enqueueAll(ctx: Pick<SyncContext, 'db' | 'now'>): number {
  let count = 0;
  ctx.db.transaction(() => {
    for (const name of SYNC_TABLE_NAMES) {
      const rows = ctx.db.select().from(table(name)).all() as Row[];
      for (const row of rows) {
        ctx.db
          .insert(syncOutbox)
          .values({
            tableName: name,
            rowId: row.id,
            op: row.deletedAt ? 'delete' : 'upsert',
            payload: JSON.stringify(row),
            createdAt: ctx.now(),
          })
          .run();
        count++;
      }
    }
  });
  return count;
}

export function pendingCount(db: AppDb): number {
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(syncOutbox)
      .get()?.n ?? 0
  );
}

/**
 * After restoring a backup while signed in: every restored row becomes the newest version (so it
 * wins last-write-wins on the server) and is queued; pull cursors are reset so rows created after
 * the backup come back from the server. A restore never deletes cloud data (D-041).
 */
export function restampAllForPush(ctx: Pick<SyncContext, 'db' | 'now'>): number {
  const now = ctx.now();
  ctx.db.transaction(() => {
    for (const name of SYNC_TABLE_NAMES) {
      const t = SYNC_TABLES[name] as unknown as AnyTable & { version: SQLiteColumn };
      ctx.db
        .update(t)
        .set({ updatedAt: now, version: sql`${t.version} + 1` } as never)
        .run();
    }
    ctx.db.delete(syncState).run();
  });
  return enqueueAll(ctx);
}
