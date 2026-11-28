import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

/** Same shape as the object drizzle's Expo migrator expects. */
export type MigrationBundle = {
  journal: {
    entries: { idx: number; version?: string; when: number; tag: string; breakpoints: boolean }[];
  };
  migrations: Record<string, string>;
};

type SyncDb = BaseSQLiteDatabase<'sync', unknown, Record<string, unknown>>;

type DialectWithMigrate = {
  migrate: (
    migrations: { sql: string[]; bps: boolean; folderMillis: number; hash: string }[],
    session: unknown,
  ) => void;
};

/**
 * Applies pending migrations inside ONE transaction (drizzle's sync dialect wraps them in
 * BEGIN … COMMIT and rolls back on error), so a failed upgrade never leaves a half-migrated
 * database (SPEC §19.3). Works for expo-sqlite in the app and better-sqlite3 in tests.
 */
export function runMigrations(db: SyncDb, bundle: MigrationBundle): void {
  const migrations = bundle.journal.entries.map((entry) => {
    const key = `m${String(entry.idx).padStart(4, '0')}`;
    const sql = bundle.migrations[key];
    if (sql === undefined) throw new Error(`Missing migration ${entry.tag}`);
    return {
      sql: sql.split('--> statement-breakpoint'),
      bps: entry.breakpoints,
      folderMillis: entry.when,
      hash: '',
    };
  });
  // `dialect` and `session` are drizzle internals shared by both sync drivers.
  const internals = db as unknown as { dialect: DialectWithMigrate; session: unknown };
  internals.dialect.migrate(migrations, internals.session);
}
