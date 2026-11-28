import { integer, text } from 'drizzle-orm/sqlite-core';

/**
 * Columns shared by every synced table (SPEC §19.1).
 * - `id`: UUID generated on the device (expo-crypto).
 * - `user_id`: owner; `'guest'` until an account exists (rewritten on sign-up, SPEC §5.3).
 * - timestamps: UTC ISO-8601 strings.
 * - `deleted_at`: soft delete / tombstone; reads exclude it by default.
 * - `version`: incremented on every local edit.
 */
export const syncColumns = {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
};

/** `YYYY-MM-DD` date without a time zone (SPEC §5.5). */
export const day = (name: string) => text(name);

/** Boolean stored as 0/1. */
export const flag = (name: string) => integer(name, { mode: 'boolean' });

/** Money in integer minor units (SPEC §5.6). JS numbers are exact up to 2^53. */
export const minor = (name: string) => integer(name);
