import { getTableColumns } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

import { SYNC_TABLES, type SyncTableName } from '@/db/syncTables';

/**
 * Column metadata shared by the Supabase schema generator and the row converter, so the server
 * schema and what the app sends can never drift apart (one source: the Drizzle schema).
 */
export type RemoteKind =
  'uuid' | 'timestamptz' | 'date' | 'boolean' | 'bigint' | 'integer' | 'double' | 'text';

export type ColumnInfo = {
  /** Drizzle / JS key (camelCase). */
  key: string;
  /** SQL column name (snake_case), identical locally and on the server. */
  name: string;
  kind: RemoteKind;
  notNull: boolean;
  enumValues: readonly string[] | null;
};

/** `YYYY-MM-DD` columns (the `day()` helper in the schema). */
const DATE_COLUMNS = new Set([
  'date',
  'deadline',
  'due_date',
  'end_date',
  'entry_date',
  'log_date',
  'occurred_on',
  'occurrence_date',
  'start_date',
  'target_date',
]);
const BIGINT_COLUMNS = new Set(['amount_minor', 'target_minor']);

function kindOf(name: string, column: SQLiteColumn): RemoteKind {
  if (name === 'id' || name === 'user_id') return 'uuid';
  if (name.endsWith('_at')) return 'timestamptz';
  if (DATE_COLUMNS.has(name)) return 'date';
  switch (column.columnType) {
    case 'SQLiteBoolean':
      return 'boolean';
    case 'SQLiteInteger':
      return BIGINT_COLUMNS.has(name) ? 'bigint' : 'integer';
    case 'SQLiteReal':
      return 'double';
    default:
      return 'text';
  }
}

const cache = new Map<SyncTableName, ColumnInfo[]>();

export function columnsOf(table: SyncTableName): ColumnInfo[] {
  const hit = cache.get(table);
  if (hit) return hit;
  const columns = Object.entries(getTableColumns(SYNC_TABLES[table])).map(([key, c]) => {
    const column = c as SQLiteColumn;
    const values = (column as unknown as { enumValues?: readonly string[] }).enumValues;
    return {
      key,
      name: column.name,
      kind: kindOf(column.name, column),
      notNull: column.notNull,
      enumValues: values && values.length ? values : null,
    };
  });
  cache.set(table, columns);
  return columns;
}

/** Local row (Drizzle object, camelCase) → server row (snake_case) for PostgREST. */
export function toRemote(
  table: SyncTableName,
  row: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of columnsOf(table)) {
    const value = row[c.key];
    out[c.name] = value === undefined ? null : value;
  }
  return out;
}

/**
 * Server row → local row. Timestamps come back as `2026-11-28T09:00:00+00:00`; they are
 * normalised to the app's `toISOString()` form so string comparison (last-write-wins) stays exact.
 */
export function fromRemote(
  table: SyncTableName,
  row: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of columnsOf(table)) {
    let value = row[c.name];
    if (value === undefined) value = null;
    if (value !== null && c.kind === 'timestamptz') value = new Date(String(value)).toISOString();
    if (value !== null && c.kind === 'date') value = String(value).slice(0, 10);
    if (value !== null && (c.kind === 'bigint' || c.kind === 'integer')) value = Number(value);
    out[c.key] = value;
  }
  return out;
}
