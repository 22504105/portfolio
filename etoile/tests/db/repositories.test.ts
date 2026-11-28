import { asc, eq } from 'drizzle-orm';

import { syncOutbox, tasks } from '@/db/schema';
import { migrations } from '@/db/migrations/bundle';
import { runMigrations } from '@/db/migrate';

import { createTestContext, createTestDb } from '../helpers/db';

function outbox(db: ReturnType<typeof createTestDb>['db']) {
  return db.select().from(syncOutbox).orderBy(asc(syncOutbox.seq)).all();
}

describe('migrations', () => {
  it('create every table from SPEC §19.2 plus the local tables', () => {
    const { sqlite } = createTestDb();
    const names = (
      sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
        name: string;
      }[]
    ).map((r) => r.name);
    for (const table of [
      'profiles',
      'user_preferences',
      'notification_settings',
      'categories',
      'tags',
      'tasks',
      'task_subtasks',
      'events',
      'event_exceptions',
      'reminders',
      'projects',
      'project_milestones',
      'notes',
      'note_tags',
      'journal_entries',
      'journal_entry_tags',
      'ideas',
      'daily_reflections',
      'goals',
      'goal_milestones',
      'habits',
      'habit_pauses',
      'habit_logs',
      'transactions',
      'recurring_transactions',
      'budgets',
      'savings_goals',
      'savings_entries',
      'attachments',
      'sync_outbox',
      'sync_state',
      'sync_conflicts',
      'scheduled_notifications',
      'app_meta',
    ]) {
      expect(names).toContain(table);
    }
  });

  it('are idempotent and keep existing data when run again', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    repos.tasks.create({ title: 'Keep me' });
    runMigrations(db, migrations);
    expect(repos.tasks.listInbox().map((t) => t.title)).toEqual(['Keep me']);
  });

  it('roll back completely when a migration fails', () => {
    const { db, sqlite } = createTestDb();
    const broken = {
      journal: {
        entries: [
          ...migrations.journal.entries,
          { idx: 1, when: Date.now() + 1000, tag: '0001_broken', breakpoints: true },
        ],
      },
      migrations: {
        ...migrations.migrations,
        m0001: 'CREATE TABLE extra (id text);--> statement-breakpoint\nTHIS IS NOT SQL;',
      },
    };
    expect(() => runMigrations(db, broken)).toThrow();
    const extra = sqlite.prepare("SELECT name FROM sqlite_master WHERE name = 'extra'").get();
    expect(extra).toBeUndefined();
  });
});

describe('tasks repository', () => {
  it('creates a row with common columns and an outbox entry in the same transaction', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const task = repos.tasks.create({ title: 'Finish moodboard', date: '2026-11-28' });

    expect(task).toMatchObject({
      id: 'guest-0001',
      userId: 'guest',
      version: 1,
      deletedAt: null,
      status: 'todo',
      priority: 'medium',
    });
    expect(task.createdAt).toBe(task.updatedAt);
    const entries = outbox(db);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tableName: 'tasks', rowId: task.id, op: 'upsert' });
    expect(JSON.parse(entries[0].payload)).toMatchObject({ title: 'Finish moodboard' });
  });

  it('bumps version and updated_at on update and on completion', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const task = repos.tasks.create({ title: 'Draft' });
    const renamed = repos.tasks.update(task.id, { title: 'Final' })!;
    const done = repos.tasks.complete(task.id).task!;

    expect(renamed.version).toBe(2);
    expect(renamed.updatedAt > task.updatedAt).toBe(true);
    expect(done).toMatchObject({ status: 'completed', version: 3 });
    expect(done.completedAt).not.toBeNull();
    expect(repos.tasks.reopen(task.id)).toMatchObject({ status: 'todo', completedAt: null });
    expect(outbox(db).map((e) => e.op)).toEqual(['upsert', 'upsert', 'upsert', 'upsert']);
  });

  it('soft-deletes with a tombstone, hides the row from reads, and can undo', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const task = repos.tasks.create({ title: 'Oops', date: '2026-11-28' });

    expect(repos.tasks.remove(task.id)).toBe(true);
    expect(repos.tasks.get(task.id)).toBeUndefined();
    expect(repos.tasks.listForDay('2026-11-28')).toEqual([]);
    const raw = db.select().from(tasks).where(eq(tasks.id, task.id)).get()!;
    expect(raw.deletedAt).not.toBeNull();
    expect(raw.version).toBe(2);
    expect(outbox(db).at(-1)).toMatchObject({ op: 'delete', rowId: task.id });

    expect(repos.tasks.remove(task.id)).toBe(false); // already deleted
    expect(repos.tasks.update(task.id, { title: 'x' })).toBeUndefined();
    expect(repos.tasks.restore(task.id)).toMatchObject({ deletedAt: null, version: 3 });
    expect(repos.tasks.listForDay('2026-11-28')).toHaveLength(1);
  });

  it('separates inbox (no date) from planned tasks', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    repos.tasks.create({ title: 'Someday' });
    repos.tasks.create({ title: 'Today', date: '2026-11-28' });
    expect(repos.tasks.listInbox().map((t) => t.title)).toEqual(['Someday']);
    expect(repos.tasks.listForDay('2026-11-28').map((t) => t.title)).toEqual(['Today']);
  });

  it('rejects invalid input at the repository boundary (Zod)', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    expect(() => repos.tasks.create({ title: '   ' })).toThrow();
    expect(() => repos.tasks.create({ title: 'Bad date', date: '2026-02-30' })).toThrow();
    expect(() =>
      repos.tasks.create({
        title: 'Backwards',
        date: '2026-11-28',
        startAt: '2026-11-28T10:00:00.000Z',
        endAt: '2026-11-28T09:00:00.000Z',
      }),
    ).toThrow();
    expect(outbox(db)).toHaveLength(0);
  });

  it('rolls back the row when writing the outbox entry fails', () => {
    const { db, sqlite } = createTestDb();
    const { repos } = createTestContext(db);
    sqlite.exec('DROP TABLE sync_outbox');
    expect(() => repos.tasks.create({ title: 'Never stored' })).toThrow();
    expect(sqlite.prepare('SELECT count(*) AS n FROM tasks').get()).toEqual({ n: 0 });
  });

  it('enforces foreign keys', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    expect(() => repos.tasks.create({ title: 'Orphan', projectId: 'missing' })).toThrow();
  });
});

describe('per-user isolation', () => {
  it('never returns or edits another user’s rows in the same file', () => {
    const { db } = createTestDb();
    const a = createTestContext(db, 'user-a');
    const b = createTestContext(db, 'user-b');
    const task = a.repos.tasks.create({ title: 'Private', date: '2026-11-28' });

    expect(b.repos.tasks.get(task.id)).toBeUndefined();
    expect(b.repos.tasks.listForDay('2026-11-28')).toEqual([]);
    expect(b.repos.tasks.update(task.id, { title: 'hijack' })).toBeUndefined();
    expect(b.repos.tasks.remove(task.id)).toBe(false);
    expect(a.repos.tasks.get(task.id)?.title).toBe('Private');
  });
});

describe('profiles and preferences', () => {
  it('creates one profile and one preferences row per user on first access', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const p1 = repos.profiles.getOrCreate();
    const p2 = repos.profiles.getOrCreate();
    expect(p1.id).toBe(p2.id);
    expect(repos.profiles.update({ displayName: '  Emma  ' }).displayName).toBe('Emma');

    const prefs = repos.preferences.get();
    expect(prefs).toMatchObject({
      currency: 'EUR',
      weekStart: 1,
      plannerStart: '06:00',
      plannerEnd: '23:00',
      theme: 'system',
      interests: [],
      hideAmounts: false,
    });
    expect(repos.preferences.get().id).toBe(prefs.id);
  });

  it('stores JSON fields and validates the patch', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const updated = repos.preferences.update({
      theme: 'dark',
      language: 'ru',
      interests: ['Fashion', 'Music'],
      defaultReminders: [10, 60],
    });
    expect(updated).toMatchObject({
      theme: 'dark',
      language: 'ru',
      interests: ['Fashion', 'Music'],
      defaultReminders: [10, 60],
      version: 2,
    });
    expect(() => repos.preferences.update({ currency: 'euro' })).toThrow();
    expect(() =>
      repos.preferences.update({ plannerStart: '22:00', plannerEnd: '07:00' }),
    ).toThrow();
  });
});

describe('categories repository', () => {
  it('lists by scope, enforces unique names and restores a deleted name', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const food = repos.categories.create({ scope: 'expense', name: 'Food' });
    repos.categories.create({ scope: 'project', name: 'Fashion' });
    expect(repos.categories.list('expense').map((c) => c.name)).toEqual(['Food']);

    // Same name again returns the existing row, never a duplicate.
    expect(repos.categories.create({ scope: 'expense', name: 'Food' }).id).toBe(food.id);
    repos.categories.remove(food.id);
    expect(repos.categories.list('expense')).toEqual([]);
    const back = repos.categories.create({ scope: 'expense', name: 'Food' });
    expect(back.id).toBe(food.id);
    expect(back.deletedAt).toBeNull();
  });
});

describe('habits and habit logs', () => {
  it('validates habit rules', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    expect(() =>
      repos.habits.create({ name: 'Water', trackingType: 'count', startDate: '2026-11-01' }),
    ).toThrow(); // needs a target
    expect(() =>
      repos.habits.create({ name: 'Gym', frequencyType: 'weekdays', startDate: '2026-11-01' }),
    ).toThrow(); // needs weekdays
    const habit = repos.habits.create({
      name: 'Water',
      trackingType: 'count',
      targetQuantity: 8,
      unit: 'glasses',
      startDate: '2026-11-01',
    });
    expect(habit).toMatchObject({ frequencyType: 'daily', targetQuantity: 8 });
  });

  it('keeps one log per habit and day, and restores after undo instead of duplicating', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const habit = repos.habits.create({ name: 'Read', startDate: '2026-11-01' });

    const first = repos.habitLogs.set({ habitId: habit.id, logDate: '2026-11-28', quantity: 1 });
    const again = repos.habitLogs.set({ habitId: habit.id, logDate: '2026-11-28', quantity: 3 });
    expect(again.id).toBe(first.id);
    expect(again.quantity).toBe(3);

    expect(repos.habitLogs.clear(habit.id, '2026-11-28')).toBe(true);
    expect(repos.habitLogs.listForDay('2026-11-28')).toEqual([]);
    const restored = repos.habitLogs.set({ habitId: habit.id, logDate: '2026-11-28', quantity: 1 });
    expect(restored.id).toBe(first.id);
    expect(restored.deletedAt).toBeNull();
    expect(repos.habitLogs.listForHabit(habit.id, '2026-11-01', '2026-11-30')).toHaveLength(1);
  });

  it('archives habits out of the active list', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const habit = repos.habits.create({ name: 'Sketch', startDate: '2026-11-01' });
    repos.habits.archive(habit.id);
    expect(repos.habits.listActive()).toEqual([]);
  });
});
