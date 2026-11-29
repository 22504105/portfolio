import { eq } from 'drizzle-orm';

import { syncConflicts, syncOutbox } from '@/db/schema';
import type { SyncTableName } from '@/db/syncTables';
import { dismissConflict, listConflicts, restoreConflict } from '@/sync/conflicts';
import {
  backoffMs,
  enqueueAll,
  pendingCount,
  RemoteError,
  restampAllForPush,
  syncOnce,
  type RemoteApi,
  type RemoteRow,
  type SyncContext,
} from '@/sync/engine';

import { createTestContext, createTestDb } from '../helpers/db';

const USER = '33333333-3333-4333-8333-333333333333';

/**
 * In-memory server with the same rules as the Supabase migration: upsert by id, last-write-wins
 * by updated_at (an older write keeps the newer row but bumps server_updated_at), a monotonic
 * server clock, and pull by server_updated_at.
 */
class FakeServer implements RemoteApi {
  tables = new Map<string, Map<string, RemoteRow & { server_updated_at: string }>>();
  private clock = Date.UTC(2026, 10, 28, 12, 0, 0);
  failNext: RemoteError | null = null;
  rejectIds = new Set<string>();
  calls = 0;

  private tick() {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }
  private t(name: string) {
    if (!this.tables.has(name)) this.tables.set(name, new Map());
    return this.tables.get(name)!;
  }
  async upsert(table: SyncTableName, rows: Record<string, unknown>[]) {
    this.calls++;
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      throw e;
    }
    if (rows.some((r) => this.rejectIds.has(String(r.id))))
      throw new RemoteError('new row violates check constraint', false);
    const out: RemoteRow[] = [];
    for (const raw of rows) {
      const row = raw as RemoteRow;
      const existing = this.t(table).get(row.id);
      const next =
        existing && row.updated_at < existing.updated_at
          ? { ...existing, server_updated_at: this.tick() }
          : { ...row, server_updated_at: this.tick() };
      this.t(table).set(row.id, next);
      out.push(next);
    }
    return out;
  }
  async pull(table: SyncTableName, since: string | null, limit: number) {
    return [...this.t(table).values()]
      .filter((r) => !since || r.server_updated_at > since)
      .sort((a, b) => (a.server_updated_at < b.server_updated_at ? -1 : 1))
      .slice(0, limit);
  }
  get(table: string, id: string) {
    return this.t(table).get(id);
  }
}

function device(server: RemoteApi, name: string) {
  const { db } = createTestDb();
  const test = createTestContext(db, USER);
  // Each device generates its own ids, as randomUUID does in the app.
  let seq = 0;
  test.ctx.newId = () => `${name}-${String(++seq).padStart(4, '0')}`;
  let n = 0;
  // Clocks of the two devices differ so updated_at ordering is under the test's control.
  const sync: SyncContext = {
    db,
    remote: server,
    now: () => new Date().toISOString(),
    newId: () => `${name}-copy-${++n}`,
    conflictCopyTitle: (title) => `${title} (conflict copy)`,
  };
  return { db, repos: test.repos, ctx: test.ctx, sync };
}

describe('sync engine (SPEC §5.4)', () => {
  it('push then pull brings a second device to the same data, and clears the outbox', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    const b = device(server, 'b');
    const task = a.repos.tasks.create({ title: 'Essay', date: '2026-11-28' });
    a.repos.notes.create({ title: 'Lecture', bodyMd: 'x' });
    expect(pendingCount(a.db)).toBeGreaterThan(0);

    const r = await syncOnce(a.sync);
    expect(r.error).toBeNull();
    expect(pendingCount(a.db)).toBe(0);

    await syncOnce(b.sync);
    expect(b.repos.tasks.get(task.id)?.title).toBe('Essay');
    expect(b.repos.notes.list().map((n) => n.title)).toContain('Lecture');
    // Pulled rows are not written to B's outbox (no echo back to the server).
    expect(pendingCount(b.db)).toBe(0);
  });

  it('retries are idempotent: pushing the same entries twice creates no duplicates', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    a.repos.tasks.create({ title: 'One' });
    server.failNext = new RemoteError('network down', true);
    const failed = await syncOnce(a.sync);
    expect(failed.error).toBe('network down');
    const entry = a.db.select().from(syncOutbox).get()!;
    expect(entry.attempts).toBe(1);
    expect(entry.lastError).toBe('network down');

    await syncOnce(a.sync);
    await syncOnce(a.sync);
    expect(server.tables.get('tasks')?.size).toBe(1);
    expect(pendingCount(a.db)).toBe(0);
  });

  it('backoff grows exponentially and is capped', () => {
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([2000, 4000, 8000, 16000]);
    expect(backoffMs(30)).toBe(300000);
  });

  it('a permanently rejected row is set aside, the rest of the outbox still syncs', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    const bad = a.repos.tasks.create({ title: 'Bad' });
    a.repos.tasks.create({ title: 'Good' });
    server.rejectIds.add(bad.id);
    const r = await syncOnce(a.sync);
    expect(r.rejected).toBe(1);
    expect(r.error).toBeNull();
    expect(pendingCount(a.db)).toBe(0);
    expect([...server.tables.get('tasks')!.values()].map((t) => t.title)).toEqual(['Good']);
    const conflict = a.db.select().from(syncConflicts).get()!;
    expect(conflict.rowId).toBe(bad.id);
    expect(conflict.payload).toContain('check constraint');
  });

  it('tombstones propagate: a delete on one device removes the row on the other', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    const b = device(server, 'b');
    const t = a.repos.tasks.create({ title: 'Temp' });
    await syncOnce(a.sync);
    await syncOnce(b.sync);
    a.repos.tasks.remove(t.id);
    await syncOnce(a.sync);
    await syncOnce(b.sync);
    expect(b.repos.tasks.get(t.id)).toBeUndefined();
    expect(server.get('tasks', t.id)?.deleted_at).not.toBeNull();
  });

  it('last-write-wins: when a newer remote version meets a dirty local row, the loser is kept in sync_conflicts', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    const b = device(server, 'b');
    const t = a.repos.tasks.create({ title: 'Draft' });
    await syncOnce(a.sync);
    await syncOnce(b.sync);

    // B edits first (older), A edits later (newer); B has not synced yet.
    b.repos.tasks.update(t.id, { title: 'B title' });
    b.db
      .update(b.ctx.db._.fullSchema.tasks)
      .set({ updatedAt: '2026-11-28T10:00:00.000Z' })
      .where(eq(b.ctx.db._.fullSchema.tasks.id, t.id))
      .run();
    a.repos.tasks.update(t.id, { title: 'A title' });
    a.db
      .update(a.ctx.db._.fullSchema.tasks)
      .set({ updatedAt: '2026-11-28T11:00:00.000Z' })
      .where(eq(a.ctx.db._.fullSchema.tasks.id, t.id))
      .run();
    await syncOnce(a.sync);

    const r = await syncOnce(b.sync);
    expect(r.conflicts).toBe(1);
    expect(b.repos.tasks.get(t.id)?.title).toBe('A title');
    const lost = b.db.select().from(syncConflicts).all();
    expect(lost).toHaveLength(1);
    expect(JSON.parse(lost[0].payload).title).toBe('B title');
    expect(server.get('tasks', t.id)?.title).toBe('A title');
  });

  it('notes and journal entries get a visible conflict copy instead of a silent loss', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    const b = device(server, 'b');
    const note = a.repos.notes.create({ title: 'Lecture', bodyMd: 'v1' });
    await syncOnce(a.sync);
    await syncOnce(b.sync);
    const notes = b.ctx.db._.fullSchema.notes;

    b.repos.notes.update(note.id, { bodyMd: 'from B' });
    b.db
      .update(notes)
      .set({ updatedAt: '2026-11-28T10:00:00.000Z' })
      .where(eq(notes.id, note.id))
      .run();
    a.repos.notes.update(note.id, { bodyMd: 'from A' });
    a.db
      .update(notes)
      .set({ updatedAt: '2026-11-28T11:00:00.000Z' })
      .where(eq(notes.id, note.id))
      .run();
    await syncOnce(a.sync);
    await syncOnce(b.sync);

    const titles = b.repos.notes.list().map((n) => [n.title, n.bodyMd]);
    expect(titles).toEqual(
      expect.arrayContaining([
        ['Lecture', 'from A'],
        ['Lecture (conflict copy)', 'from B'],
      ]),
    );
    // The copy is a normal note: it reaches the server and device A.
    await syncOnce(a.sync);
    expect(a.repos.notes.list().map((n) => n.title)).toContain('Lecture (conflict copy)');
  });

  it('if the server already had a newer version than the one pushed, the push result is treated as a conflict', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    const b = device(server, 'b');
    const t = a.repos.tasks.create({ title: 'X' });
    await syncOnce(a.sync);
    await syncOnce(b.sync);
    const tasks = a.ctx.db._.fullSchema.tasks;
    a.repos.tasks.update(t.id, { title: 'newer on A' });
    a.db
      .update(tasks)
      .set({ updatedAt: '2026-11-28T11:00:00.000Z' })
      .where(eq(tasks.id, t.id))
      .run();
    await syncOnce(a.sync);
    b.repos.tasks.update(t.id, { title: 'older on B' });
    b.db
      .update(tasks)
      .set({ updatedAt: '2026-11-28T10:00:00.000Z' })
      .where(eq(tasks.id, t.id))
      .run();
    const r = await syncOnce(b.sync);
    expect(r.conflicts).toBeGreaterThanOrEqual(1);
    expect(b.repos.tasks.get(t.id)?.title).toBe('newer on A');
    expect(b.db.select().from(syncConflicts).all()).toHaveLength(1);
  });

  it('natural-key rows created on two devices merge into one row', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    const b = device(server, 'b');
    a.repos.categories.create({ scope: 'expense', name: 'Food' });
    b.repos.categories.create({ scope: 'expense', name: 'Food' });
    // Real edits (a default row that was only read is not synced: see the singleton tests below).
    a.repos.preferences.update({ currency: 'USD' });
    b.repos.preferences.update({ currency: 'TRY' });
    await syncOnce(a.sync);
    const r = await syncOnce(b.sync);
    expect(r.error).toBeNull();
    expect([...server.tables.get('categories')!.values()]).toHaveLength(1);
    expect([...server.tables.get('user_preferences')!.values()]).toHaveLength(1);
    expect(b.repos.categories.list('expense')).toHaveLength(1);
  });

  it('enqueueAll marks every row dirty for the first full push', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    a.repos.tasks.create({ title: 'One' });
    a.repos.habits.create({ name: 'Read', startDate: '2026-11-01' });
    a.db.delete(syncOutbox).run();
    const n = enqueueAll(a.sync);
    expect(n).toBeGreaterThanOrEqual(2);
    await syncOnce(a.sync);
    expect(server.tables.get('habits')?.size).toBe(1);
    expect(server.tables.get('tasks')?.size).toBe(1);
  });
});

describe('conflicts viewer', () => {
  it('lists lost versions with a label, restores one as the newest edit, dismisses another', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db, USER);
    const t = repos.tasks.create({ title: 'Current' });
    db.insert(syncConflicts)
      .values([
        {
          tableName: 'tasks',
          rowId: t.id,
          payload: JSON.stringify({ ...repos.tasks.get(t.id), title: 'Lost title' }),
          detectedAt: '2026-11-29T08:00:00.000Z',
        },
        {
          tableName: 'tasks',
          rowId: 'x',
          payload: JSON.stringify({ rejected: 'check constraint', row: { id: 'x', title: 'Bad' } }),
          detectedAt: '2026-11-29T07:00:00.000Z',
        },
      ])
      .run();
    const items = listConflicts(db);
    expect(items.map((i) => [i.label, i.rejectedReason])).toEqual([
      ['Lost title', null],
      ['Bad', 'check constraint'],
    ]);
    db.delete(syncOutbox).run();
    restoreConflict(db, items[0], '2026-11-29T09:00:00.000Z');
    expect(repos.tasks.get(t.id)?.title).toBe('Lost title');
    expect(pendingCount(db)).toBe(1);
    dismissConflict(db, items[1].id, '2026-11-29T09:00:00.000Z');
    expect(listConflicts(db)).toEqual([]);
  });
});

describe('restore while signed in', () => {
  it('restored rows win on the server; rows created after the backup come back', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    const t = a.repos.tasks.create({ title: 'From backup' });
    await syncOnce(a.sync);
    // Another device later renames it and adds a task.
    const b = device(server, 'b');
    await syncOnce(b.sync);
    b.repos.tasks.update(t.id, { title: 'Renamed later' });
    const later = b.repos.tasks.create({ title: 'Created later' });
    await syncOnce(b.sync);
    // A restores its old state (the task is still "From backup" locally) and re-stamps.
    a.db.delete(syncOutbox).run();
    restampAllForPush({ db: a.db, now: () => new Date(Date.now() + 60_000).toISOString() });
    await syncOnce(a.sync);
    expect(server.get('tasks', t.id)?.title).toBe('From backup');
    expect(a.repos.tasks.get(later.id)?.title).toBe('Created later');
  });
});

describe('singleton rows on a newly signed-in device', () => {
  it("does not overwrite the account's name and preferences with the new device's defaults", async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    a.repos.profiles.update({ displayName: 'Анна' });
    a.repos.preferences.update({ language: 'ru', onboardedAt: '2026-11-01T10:00:00.000Z' });
    await syncOnce(a.sync);

    // Later, a second phone opens the account's empty file: screens read the profile and the
    // preferences before the first sync has pulled anything.
    const b = device(server, 'b');
    b.ctx.now = () => new Date(Date.UTC(2026, 11, 5, 9, 0, 0)).toISOString();
    expect(b.repos.profiles.getOrCreate().displayName).toBe('');
    expect(b.repos.preferences.get().onboardedAt).toBeNull();

    await syncOnce(b.sync);
    expect(b.repos.profiles.getOrCreate().displayName).toBe('Анна');
    expect(b.repos.preferences.get().language).toBe('ru');
    expect(b.repos.preferences.get().onboardedAt).toBe('2026-11-01T10:00:00.000Z');

    await syncOnce(a.sync);
    expect(a.repos.profiles.getOrCreate().displayName).toBe('Анна');
  });

  it('a real edit on the new device still wins over the older server value', async () => {
    const server = new FakeServer();
    const a = device(server, 'a');
    a.repos.profiles.update({ displayName: 'Анна' });
    await syncOnce(a.sync);
    const b = device(server, 'b');
    b.ctx.now = () => new Date(Date.UTC(2026, 11, 5, 9, 0, 0)).toISOString();
    b.repos.profiles.update({ displayName: 'Аня' });
    await syncOnce(b.sync);
    await syncOnce(a.sync);
    expect(a.repos.profiles.getOrCreate().displayName).toBe('Аня');
  });
});
