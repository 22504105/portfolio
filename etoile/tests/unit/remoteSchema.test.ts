import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SYNC_TABLE_NAMES } from '@/db/syncTables';
import { columnsOf, fromRemote, toRemote } from '@/sync/columns';
import { buildMigrationSql } from '@/sync/remoteSchema';

describe('Supabase schema (generated from the local schema)', () => {
  it('the committed migration is exactly the generated one (run npm run supabase:schema)', () => {
    const committed = readFileSync(
      join(__dirname, '../../supabase/migrations/20261129000000_etoile_init.sql'),
      'utf8',
    ).replace(/\r\n/g, '\n');
    expect(committed).toBe(buildMigrationSql());
  });

  it('every synced table has RLS for all four operations and a pull index', () => {
    const sql = buildMigrationSql();
    for (const t of SYNC_TABLE_NAMES) {
      expect(sql).toContain(`alter table public.${t} enable row level security;`);
      for (const op of ['select', 'insert', 'update', 'delete'])
        expect(sql).toContain(`create policy ${t}_${op} on public.${t} for ${op} to authenticated`);
      expect(sql).toContain(`create index ${t}_pull_idx`);
    }
  });
});

describe('row conversion', () => {
  it('round-trips a row and normalises server timestamps and numbers', () => {
    const local = {
      id: 'a1',
      userId: 'u1',
      createdAt: '2026-11-28T09:00:00.000Z',
      updatedAt: '2026-11-28T09:00:01.000Z',
      deletedAt: null,
      version: 3,
      kind: 'expense',
      amountMinor: 1840,
      currency: 'EUR',
      occurredOn: '2026-11-28',
      categoryId: null,
      description: 'Metro',
      paymentMethod: 'card',
      recurringId: null,
      occurrenceDate: null,
    };
    const remote = toRemote('transactions', local);
    expect(remote).toMatchObject({ user_id: 'u1', amount_minor: 1840, occurred_on: '2026-11-28' });
    const back = fromRemote('transactions', {
      ...remote,
      created_at: '2026-11-28T09:00:00+00:00',
      updated_at: '2026-11-28T12:00:01+03:00',
      amount_minor: '1840',
      server_updated_at: '2026-11-28T09:00:02+00:00',
    });
    expect(back).toEqual({ ...local, updatedAt: '2026-11-28T09:00:01.000Z' });
  });

  it('maps column kinds sensibly', () => {
    const kinds = Object.fromEntries(columnsOf('transactions').map((c) => [c.name, c.kind]));
    expect(kinds).toMatchObject({
      id: 'uuid',
      user_id: 'uuid',
      created_at: 'timestamptz',
      occurred_on: 'date',
      amount_minor: 'bigint',
      category_id: 'text',
    });
  });
});
