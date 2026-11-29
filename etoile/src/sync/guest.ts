import { eq } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import type { Repositories } from '@/db/repositories';
import { appMeta, profiles, syncConflicts, syncOutbox } from '@/db/schema';
import { SYNC_TABLES, SYNC_TABLE_NAMES, type SyncTableName } from '@/db/syncTables';
import type { AppDb } from '@/db/types';
import { hasNaturalKey, naturalId } from '@/domain/uuid';

/**
 * Guest → account (SPEC §5.3). Rows from the guest file are written into the account's file with
 * the account's `user_id` and queued for push.
 *
 * - `copy` — sign-up from guest: the account file is new, everything moves over.
 * - `merge` — logging into an existing account while guest data exists, after the user chose
 *   "Merge": rows are added next to the account's; rows with a natural key (categories, tags,
 *   preferences, reflections of a day…) get the account's deterministic ids (D-041), so "Food" in
 *   both becomes one category and references are rewritten to it. On the same row, the newer
 *   `updated_at` wins; the account keeps its own preferences and profile.
 *
 * The guest file itself is deleted by the caller only after the first successful full push
 * (`GUEST_IMPORT_PENDING` in app_meta).
 */
export const GUEST_IMPORT_PENDING = 'guest_import_pending';

type Row = Record<string, unknown> & { id: string; updatedAt: string };
type AnyTable = SQLiteTable & { id: SQLiteColumn };
const tbl = (name: SyncTableName) => SYNC_TABLES[name] as unknown as AnyTable;

/** Columns that point at rows of a table whose ids can change during the import. */
const REFERENCES: Record<string, SyncTableName> = { categoryId: 'categories', tagId: 'tags' };

export function hasGuestData(guest: AppDb): boolean {
  // Preferences and profile always exist; anything else means the guest really used the app.
  return SYNC_TABLE_NAMES.some(
    (name) =>
      name !== 'user_preferences' &&
      name !== 'profiles' &&
      name !== 'categories' &&
      !!guest
        .select({ id: tbl(name).id })
        .from(tbl(name))
        .limit(1)
        .get(),
  );
}

export function importGuestData(
  guest: AppDb,
  target: AppDb,
  userId: string,
  mode: 'copy' | 'merge',
  now: () => string,
): { imported: number; conflicts: number } {
  const remap = new Map<string, string>();
  const rowsByTable = new Map<SyncTableName, Row[]>();
  for (const name of SYNC_TABLE_NAMES) {
    const rows = (guest.select().from(tbl(name)).all() as Row[]).filter((r) => !r.deletedAt);
    rowsByTable.set(name, rows);
  }
  // Parents first: categories and tags get their account ids, then references follow them.
  for (const name of ['categories', 'tags'] as const) {
    for (const row of rowsByTable.get(name)!) {
      const id = naturalId(name, row, userId);
      if (id) remap.set(`${name}:${row.id}`, id);
    }
  }

  let imported = 0;
  let conflicts = 0;
  target.transaction(() => {
    for (const name of SYNC_TABLE_NAMES) {
      const accountHasSingleton =
        mode === 'merge' &&
        (name === 'user_preferences' || name === 'profiles') &&
        !!target
          .select({ id: tbl(name).id })
          .from(tbl(name))
          .limit(1)
          .get();
      if (accountHasSingleton) continue;

      for (const original of rowsByTable.get(name)!) {
        const row: Row = { ...original, userId };
        for (const [column, parent] of Object.entries(REFERENCES)) {
          const value = row[column];
          if (typeof value === 'string') row[column] = remap.get(`${parent}:${value}`) ?? value;
        }
        if (hasNaturalKey(name)) row.id = naturalId(name, row, userId) ?? row.id;

        const existing = target
          .select()
          .from(tbl(name))
          .where(eq(tbl(name).id, row.id))
          .get() as Row | undefined;
        if (existing && existing.updatedAt >= row.updatedAt) continue;
        try {
          target
            .insert(tbl(name))
            .values(row)
            .onConflictDoUpdate({ target: tbl(name).id, set: row })
            .run();
        } catch {
          // Same natural key under another id in the account (data from before D-041).
          target
            .insert(syncConflicts)
            .values({
              tableName: name,
              rowId: row.id,
              payload: JSON.stringify(row),
              detectedAt: now(),
            })
            .run();
          conflicts++;
          continue;
        }
        target
          .insert(syncOutbox)
          .values({
            tableName: name,
            rowId: row.id,
            op: 'upsert',
            payload: JSON.stringify(row),
            createdAt: now(),
          })
          .run();
        imported++;
      }
    }
    target
      .insert(appMeta)
      .values({ key: GUEST_IMPORT_PENDING, value: now() })
      .onConflictDoUpdate({ target: appMeta.key, set: { value: now() } })
      .run();
  });
  return { imported, conflicts };
}

export function guestImportPending(db: AppDb): boolean {
  return !!db.select().from(appMeta).where(eq(appMeta.key, GUEST_IMPORT_PENDING)).get();
}

export function clearGuestImportPending(db: AppDb): void {
  db.delete(appMeta).where(eq(appMeta.key, GUEST_IMPORT_PENDING)).run();
}

/**
 * The name typed during onboarding (as a guest) fills the account's profile when the account has
 * no name yet — also when the guest has no other data and nothing is imported. An existing account
 * name is never replaced. Returns whether the name was taken over.
 */
export function adoptGuestName(guest: AppDb, account: Repositories): boolean {
  const row = guest.select().from(profiles).limit(1).get() as { displayName: string } | undefined;
  const name = row?.displayName.trim() ?? '';
  if (!name) return false;
  if (account.profiles.getOrCreate().displayName.trim()) return false;
  account.profiles.update({ displayName: name });
  return true;
}
