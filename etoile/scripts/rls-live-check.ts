/**
 * Live security check against YOUR Supabase project (SPEC §17), through the public API exactly as
 * the app talks to it — no service-role key. Needs two confirmed test accounts:
 *
 *   PowerShell:
 *   $env:EXPO_PUBLIC_SUPABASE_URL="https://<ref>.supabase.co"
 *   $env:EXPO_PUBLIC_SUPABASE_ANON_KEY="<publishable key>"
 *   $env:RLS_A_EMAIL="..."; $env:RLS_A_PASSWORD="..."
 *   $env:RLS_B_EMAIL="..."; $env:RLS_B_PASSWORD="..."
 *   npm run test:rls:live
 *
 * B writes one row into every synced table and uploads a file; A then tries to read, insert as B,
 * update, take over by upsert, delete and download. Everything B created is removed at the end.
 */
import { randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { SYNC_TABLE_NAMES, type SyncTableName } from '../src/db/syncTables';
import { columnsOf } from '../src/sync/columns';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const KEEP = process.env.RLS_KEEP === '1';

let passed = 0;
const failures: string[] = [];
const check = (name: string, ok: boolean, detail = '') => {
  if (ok) passed++;
  else failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
};

function sample(table: SyncTableName, userId: string): Record<string, unknown> {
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
        text: 'rls-check',
      }[c.kind];
  }
  return row;
}

async function signIn(
  email: string,
  password: string,
): Promise<{ client: SupabaseClient; id: string }> {
  const client = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error(`sign-in failed for ${email}: ${error?.message}`);
  return { client, id: data.user.id };
}

async function main() {
  if (!URL || !KEY || !process.env.RLS_A_EMAIL || !process.env.RLS_B_EMAIL) {
    console.error(
      'Set EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY and RLS_A_/RLS_B_ EMAIL and PASSWORD.',
    );
    process.exit(2);
  }
  const A = await signIn(process.env.RLS_A_EMAIL!, process.env.RLS_A_PASSWORD ?? '');
  const B = await signIn(process.env.RLS_B_EMAIL!, process.env.RLS_B_PASSWORD ?? '');
  const created: { table: SyncTableName; id: string }[] = [];

  try {
    for (const table of SYNC_TABLE_NAMES) {
      const row = sample(table, B.id);
      const own = await B.client.from(table).insert(row);
      check(`${table}: B can write own row`, !own.error, own.error?.message);
      if (own.error) continue;
      created.push({ table, id: row.id as string });

      const all = await A.client.from(table).select('id').eq('user_id', B.id);
      check(`${table}: A cannot select B's rows`, !all.error && all.data?.length === 0);
      const byId = await A.client.from(table).select('id').eq('id', row.id);
      check(`${table}: A cannot select B's row by id`, !byId.error && byId.data?.length === 0);
      const forged = await A.client.from(table).insert(sample(table, B.id));
      check(`${table}: A cannot insert as B`, !!forged.error);
      const upd = await A.client
        .from(table)
        .update({ updated_at: new Date(Date.now() + 86400000).toISOString() })
        .eq('id', row.id)
        .select('id');
      check(`${table}: A cannot update B's row`, (upd.data?.length ?? 0) === 0);
      const takeover = await A.client
        .from(table)
        .upsert({ ...sample(table, A.id), id: row.id }, { onConflict: 'id' });
      check(`${table}: A cannot take over B's row by upsert`, !!takeover.error);
      const del = await A.client.from(table).delete().eq('id', row.id).select('id');
      check(`${table}: A cannot delete B's row`, (del.data?.length ?? 0) === 0);
      const still = await B.client.from(table).select('user_id').eq('id', row.id).single();
      check(`${table}: B's row is intact`, still.data?.user_id === B.id);
    }

    const path = `${B.id}/${randomUUID()}.png`;
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/axfzX8AAAAASUVORK5CYII=',
      'base64',
    );
    const up = await B.client.storage
      .from('attachments')
      .upload(path, png, { contentType: 'image/png' });
    check('storage: B can upload into own folder', !up.error, up.error?.message);
    const dl = await A.client.storage.from('attachments').download(path);
    check('storage: A cannot download B’s file', !!dl.error);
    const list = await A.client.storage.from('attachments').list(B.id);
    check('storage: A cannot list B’s folder', (list.data?.length ?? 0) === 0);
    const intrude = await A.client.storage
      .from('attachments')
      .upload(`${B.id}/intruder.png`, png, { contentType: 'image/png' });
    check('storage: A cannot upload into B’s folder', !!intrude.error);
    const rm = await A.client.storage.from('attachments').remove([path]);
    const stillThere = await B.client.storage.from('attachments').download(path);
    check('storage: A cannot delete B’s file', !stillThere.error, rm.error?.message);
    if (!KEEP) await B.client.storage.from('attachments').remove([path]);
    else console.log(`kept test file: ${path}`);
  } finally {
    // RLS_KEEP=1: leave the test rows (they go with the test users) — nothing is deleted.
    if (!KEEP)
      for (const c of created.reverse()) await B.client.from(c.table).delete().eq('id', c.id);
    else console.log(`kept ${created.length} test rows of user B`);
  }

  console.log(`Live RLS check: ${passed} passed, ${failures.length} failed`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  if (failures.length) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
