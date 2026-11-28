import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import { migrations } from './migrations/bundle';
import { runMigrations } from './migrate';
import * as schema from './schema';
import { dbFileName, type AppDb, type DbOwner } from './types';

export type OpenedDatabase = {
  db: AppDb;
  fileName: string;
  close: () => void;
};

/**
 * Opens (creating if needed) the owner's database file, enables foreign keys and WAL, and applies
 * pending migrations in one transaction. Throws if a migration fails — the caller shows an error
 * state and the previous schema stays intact (the migration transaction rolled back).
 */
export function openAppDatabase(owner: DbOwner): OpenedDatabase {
  const fileName = dbFileName(owner);
  // The change listener powers Drizzle's useLiveQuery.
  const sqlite: SQLiteDatabase = openDatabaseSync(fileName, { enableChangeListener: true });
  sqlite.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const db = drizzle(sqlite, { schema }) as unknown as AppDb;
  try {
    runMigrations(db, migrations);
  } catch (error) {
    sqlite.closeSync();
    throw error;
  }
  return { db, fileName, close: () => sqlite.closeSync() };
}
