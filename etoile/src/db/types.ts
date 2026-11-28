import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type * as schema from './schema';

/**
 * A synchronous Drizzle database over the ÉTOILE schema. expo-sqlite (app) and better-sqlite3
 * (tests) both satisfy it, so repositories run unchanged against both.
 */
export type AppDb = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

/** Who a database file belongs to (SPEC §5.2, §19.4). */
export type DbOwner = { kind: 'guest' } | { kind: 'user'; userId: string } | { kind: 'demo' };

/** The `user_id` written into rows. Guest rows are rewritten on sign-up (SPEC §5.3). */
export const GUEST_USER_ID = 'guest';
export const DEMO_USER_ID = 'demo';

export function ownerUserId(owner: DbOwner): string {
  if (owner.kind === 'user') return owner.userId;
  return owner.kind === 'demo' ? DEMO_USER_ID : GUEST_USER_ID;
}

/** One database file per user; data from different accounts never mixes. */
export function dbFileName(owner: DbOwner): string {
  if (owner.kind === 'user') {
    if (!/^[A-Za-z0-9-]+$/.test(owner.userId)) throw new Error('Invalid user id for a file name');
    return `etoile-${owner.userId}.db`;
  }
  return owner.kind === 'demo' ? 'etoile-demo.db' : 'etoile-guest.db';
}
