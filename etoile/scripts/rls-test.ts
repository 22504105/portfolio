/**
 * Security test (SPEC §17): with two accounts A and B, A can never select, insert, update, delete
 * or download anything that belongs to B — on every synced table and in the attachments bucket.
 *
 * Runs the real migration (supabase/migrations) on a throwaway PostgreSQL (embedded-postgres) with
 * a small shim for what Supabase provides (API roles, auth.uid(), storage schema), and acts as the
 * `authenticated` role with JWT claims exactly as PostgREST does. Also checks the server-side
 * last-write-wins trigger. `npm run test:rls`.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';

import EmbeddedPostgres from 'embedded-postgres';
import type { Client } from 'pg';

import { SYNC_TABLE_NAMES, type SyncTableName } from '../src/db/syncTables';
import { columnsOf } from '../src/sync/columns';

const ROOT = resolve(__dirname, '..');
const DATA_ROOT = join(ROOT, '.tmp');

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail = '') {
  if (ok) passed++;
  else failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() =>
        address && typeof address === 'object' ? done(address.port) : fail(new Error('no port')),
      );
    });
  });
}

/** A minimal valid row for any synced table, owned by `userId`. */
function sampleRow(table: SyncTableName, userId: string): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  const now = new Date().toISOString();
  for (const c of columnsOf(table)) {
    if (c.name === 'id') row.id = randomUUID();
    else if (c.name === 'user_id') row.user_id = userId;
    else if (c.name === 'deleted_at') row.deleted_at = null;
    else if (c.enumValues) row[c.name] = c.enumValues[0];
    else if (!c.notNull && c.name !== 'created_at' && c.name !== 'updated_at') row[c.name] = null;
    else
      row[c.name] = {
        uuid: randomUUID(),
        timestamptz: now,
        date: '2026-11-28',
        boolean: false,
        bigint: 100,
        integer: 1,
        double: 1,
        text: 'x',
      }[c.kind];
  }
  return row;
}

async function asUser<T>(db: Client, userId: string | null, run: () => Promise<T>): Promise<T> {
  await db.query('begin');
  try {
    if (userId) {
      await db.query('set local role authenticated');
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: userId, role: 'authenticated' }),
      ]);
    } else {
      await db.query('set local role anon');
    }
    const result = await run();
    await db.query('commit');
    return result;
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
}

async function denied(db: Client, userId: string | null, sql: string, params: unknown[] = []) {
  try {
    await asUser(db, userId, () => db.query(sql, params));
    return false;
  } catch {
    return true;
  }
}

function insertSql(table: string, row: Record<string, unknown>) {
  const cols = Object.keys(row);
  return {
    sql: `insert into public.${table} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`,
    params: Object.values(row),
  };
}

async function main() {
  mkdirSync(DATA_ROOT, { recursive: true });
  const databaseDir = mkdtempSync(join(DATA_ROOT, 'pg-'));
  const port = await freePort();
  const postgres = new EmbeddedPostgres({
    databaseDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
    onError: () => {},
  });
  await postgres.initialise();
  await postgres.start();
  try {
    await postgres.createDatabase('etoile_test');
    const db = postgres.getPgClient('etoile_test');
    await db.connect();
    await db.query(readFileSync(join(ROOT, 'supabase/tests/supabase-shim.sql'), 'utf8'));
    for (const file of readdirSync(join(ROOT, 'supabase/migrations')).sort()) {
      await db.query(readFileSync(join(ROOT, 'supabase/migrations', file), 'utf8'));
    }
    // Negative control: RLS_BREAK=1 removes protection from one table; the test must then fail.
    if (process.env.RLS_BREAK) {
      await db.query('alter table public.notes disable row level security');
      await db.query('drop policy attachments_select on storage.objects');
      await db.query(
        'create policy attachments_select on storage.objects for select to authenticated using (true)',
      );
    }

    const A = randomUUID();
    const B = randomUUID();
    await db.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [
      A,
      'a@example.test',
      B,
      'b@example.test',
    ]);

    for (const table of SYNC_TABLE_NAMES) {
      // B creates a row through the API role (proves an owner can write their own data).
      const bRow = sampleRow(table, B);
      const ins = insertSql(table, bRow);
      let ownInsert = true;
      try {
        await asUser(db, B, () => db.query(ins.sql, ins.params));
      } catch (e) {
        ownInsert = false;
        check(`${table}: owner can insert`, false, (e as Error).message);
        continue;
      }
      check(`${table}: owner can insert`, ownInsert);

      const seen = await asUser(db, A, () => db.query(`select id from public.${table}`));
      check(`${table}: A cannot select B's rows`, seen.rowCount === 0);

      const byId = await asUser(db, A, () =>
        db.query(`select id from public.${table} where id = $1`, [bRow.id]),
      );
      check(`${table}: A cannot select B's row by id`, byId.rowCount === 0);

      const forged = insertSql(table, sampleRow(table, B));
      check(
        `${table}: A cannot insert a row owned by B`,
        await denied(db, A, forged.sql, forged.params),
      );

      const upd = await asUser(db, A, () =>
        db.query(`update public.${table} set updated_at = now() + interval '1 day' where id = $1`, [
          bRow.id,
        ]),
      );
      check(`${table}: A cannot update B's row`, upd.rowCount === 0);

      // Upsert by B's id (what the sync push does) must fail, not take the row over.
      const takeover = insertSql(table, { ...sampleRow(table, A), id: bRow.id });
      check(
        `${table}: A cannot upsert over B's row`,
        await denied(
          db,
          A,
          `${takeover.sql} on conflict (id) do update set updated_at = excluded.updated_at, user_id = excluded.user_id`,
          takeover.params,
        ),
      );

      const del = await asUser(db, A, () =>
        db.query(`delete from public.${table} where id = $1`, [bRow.id]),
      );
      check(`${table}: A cannot delete B's row`, del.rowCount === 0);

      check(
        `${table}: anon cannot select`,
        await denied(db, null, `select id from public.${table}`),
      );

      const still = await db.query(`select user_id from public.${table} where id = $1`, [bRow.id]);
      check(`${table}: B's row is intact`, still.rows[0]?.user_id === B);
    }

    // Storage: per-user folders in the private attachments bucket.
    const bPath = `${B}/${randomUUID()}.jpg`;
    await asUser(db, B, () =>
      db.query(
        `insert into storage.objects (bucket_id, name, owner) values ('attachments', $1, $2)`,
        [bPath, B],
      ),
    );
    const bFiles = await asUser(db, A, () =>
      db.query(`select name from storage.objects where bucket_id = 'attachments'`),
    );
    check('storage: A cannot list or download B’s files', bFiles.rowCount === 0);
    check(
      'storage: A cannot upload into B’s folder',
      await denied(
        db,
        A,
        `insert into storage.objects (bucket_id, name, owner) values ('attachments', $1, $2)`,
        [`${B}/evil.jpg`, A],
      ),
    );
    const sUpd = await asUser(db, A, () =>
      db.query(`update storage.objects set name = $1 where name = $2`, [`${A}/stolen.jpg`, bPath]),
    );
    check('storage: A cannot overwrite or move B’s file', sUpd.rowCount === 0);
    const sDel = await asUser(db, A, () =>
      db.query(`delete from storage.objects where name = $1`, [bPath]),
    );
    check('storage: A cannot delete B’s file', sDel.rowCount === 0);
    const own = await asUser(db, A, () =>
      db.query(
        `insert into storage.objects (bucket_id, name, owner) values ('attachments', $1, $2) returning id`,
        [`${A}/mine.jpg`, A],
      ),
    );
    check('storage: A can upload into their own folder', own.rowCount === 1);

    // Server-side last-write-wins and immutable owner (decision D-041).
    const note = sampleRow('notes', A);
    note.updated_at = '2026-11-28T10:00:00.000Z';
    const ni = insertSql('notes', note);
    await asUser(db, A, () => db.query(ni.sql, ni.params));
    const before = await db.query('select server_updated_at from public.notes where id = $1', [
      note.id,
    ]);
    await asUser(db, A, () =>
      db.query(
        `update public.notes set title = 'older', updated_at = '2026-11-28T09:00:00Z' where id = $1`,
        [note.id],
      ),
    );
    const after = await db.query(
      'select title, server_updated_at from public.notes where id = $1',
      [note.id],
    );
    check('LWW: an older write does not replace a newer row', after.rows[0].title === note.title);
    check(
      'LWW: the rejected write bumps server_updated_at so devices pull the winner',
      after.rows[0].server_updated_at > before.rows[0].server_updated_at,
    );
    await asUser(db, A, () =>
      db.query(
        `update public.notes set title = 'newer', updated_at = '2026-11-28T11:00:00Z' where id = $1`,
        [note.id],
      ),
    );
    const newer = await db.query('select title from public.notes where id = $1', [note.id]);
    check('LWW: a newer write is applied', newer.rows[0].title === 'newer');

    // Deleting the auth user removes all their rows (account deletion relies on this).
    await db.query('delete from auth.users where id = $1', [B]);
    let left = 0;
    for (const table of SYNC_TABLE_NAMES) {
      const r = await db.query(
        `select count(*)::int as n from public.${table} where user_id = $1`,
        [B],
      );
      left += r.rows[0].n;
    }
    check('account deletion: every row of the user is removed', left === 0);

    await db.end();
  } finally {
    await postgres.stop();
    rmSync(databaseDir, { recursive: true, force: true });
  }

  console.log(`RLS security test: ${passed} passed, ${failures.length} failed`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  if (failures.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
