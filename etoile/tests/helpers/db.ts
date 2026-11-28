import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';

import { migrations } from '@/db/migrations/bundle';
import { runMigrations } from '@/db/migrate';
import { createRepositories, type RepoContext } from '@/db/repositories';
import * as schema from '@/db/schema';
import type { AppDb } from '@/db/types';

/**
 * A fresh in-memory SQLite database with the app's migrations applied — the same SQL the
 * device runs. Time and ids are deterministic so assertions can be exact.
 */
export function createTestDb() {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema }) as unknown as AppDb;
  runMigrations(db, migrations);
  return { db, sqlite };
}

export function createTestContext(db: AppDb, userId = 'guest') {
  let tick = 0;
  let seq = 0;
  const ctx: RepoContext = {
    db,
    userId,
    now: () => new Date(Date.UTC(2026, 10, 28, 9, 0, tick++)).toISOString(),
    newId: () => `${userId}-${String(++seq).padStart(4, '0')}`,
  };
  return { ctx, repos: createRepositories(ctx) };
}
