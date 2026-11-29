import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';

import { migrations } from '@/db/migrations/bundle';
import { runMigrations } from '@/db/migrate';
import * as schema from '@/db/schema';
import type { AppDb } from '@/db/types';
import { goalProgress } from '@/domain/goals';
import { exportBackup, restoreBackup, validateBackup } from '@/services/backup';

import { createTestContext, createTestDb } from '../helpers/db';

function setup() {
  const { db } = createTestDb();
  return { db, ...createTestContext(db) };
}

describe('migration 0001 (goals.completed_at)', () => {
  it('upgrades a database made by the first migration without losing rows', () => {
    const sqlite = new Database(':memory:');
    const db = drizzle(sqlite, { schema }) as unknown as AppDb;
    const first = {
      journal: { entries: migrations.journal.entries.slice(0, 1) },
      migrations: { m0000: migrations.migrations.m0000 },
    };
    runMigrations(db, first);
    sqlite
      .prepare(
        "INSERT INTO goals (id, user_id, created_at, updated_at, name) VALUES ('g1','guest','x','x','Run 10k')",
      )
      .run();
    runMigrations(db, migrations);
    const row = sqlite.prepare("SELECT name, completed_at FROM goals WHERE id = 'g1'").get() as {
      name: string;
      completed_at: string | null;
    };
    expect(row).toEqual({ name: 'Run 10k', completed_at: null });
  });
});

describe('goals', () => {
  it('three progress methods, milestones, linked tasks, completed archive', () => {
    const { repos } = setup();
    const g = repos.goals.create({
      name: 'Portfolio',
      progressMethod: 'numeric',
      targetValue: 10,
      unit: 'pieces',
    });
    repos.goals.setProgress(g.id, { currentValue: 4 });
    expect(goalProgress(repos.goals.get(g.id)!, [])).toBe(0.4);

    repos.goals.update(g.id, { progressMethod: 'milestones' });
    const m = repos.goalMilestones.add({ goalId: g.id, title: 'Shoot' });
    repos.goalMilestones.add({ goalId: g.id, title: 'Edit' });
    repos.goalMilestones.setDone(m.id, true);
    expect(goalProgress(repos.goals.get(g.id)!, repos.goalMilestones.list(g.id))).toBe(0.5);

    const task = repos.tasks.create({ title: 'Book studio' });
    expect(repos.goals.linkableTasks().map((t) => t.id)).toContain(task.id);
    repos.goals.linkTask(g.id, task.id);
    expect(repos.goals.tasks(g.id).map((t) => t.id)).toEqual([task.id]);
    expect(repos.goals.linkableTasks().map((t) => t.id)).not.toContain(task.id);
    repos.goals.unlinkTask(task.id);
    expect(repos.goals.tasks(g.id)).toEqual([]);

    repos.goals.complete(g.id);
    expect(repos.goals.list()).toEqual([]);
    expect(repos.goals.list('done').map((x) => x.id)).toEqual([g.id]);
    const done = repos.goals.get(g.id)!;
    expect(
      repos.goals.completedBetween('2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z'),
    ).toHaveLength(1);
    expect(done.completedAt).not.toBeNull();
    repos.goals.reopen(g.id);
    expect(repos.goals.list().map((x) => x.id)).toEqual([g.id]);
  });

  it('lists active goals by target date, undated last', () => {
    const { repos } = setup();
    repos.goals.create({ name: 'No date' });
    repos.goals.create({ name: 'Later', targetDate: '2027-01-01' });
    repos.goals.create({ name: 'Soon', targetDate: '2026-12-01' });
    expect(repos.goals.list().map((g) => g.name)).toEqual(['Soon', 'Later', 'No date']);
  });
});

describe('habit pauses and archive', () => {
  it('pause opens a period, resume closes it the day before; pausing twice is one period', () => {
    const { repos } = setup();
    const h = repos.habits.create({ name: 'Run', startDate: '2026-11-01' });
    repos.habitPauses.pause(h.id, '2026-11-20');
    repos.habitPauses.pause(h.id, '2026-11-21');
    expect(repos.habitPauses.isPaused(h.id)).toBe(true);
    repos.habitPauses.resume(h.id, '2026-11-25');
    expect(repos.habitPauses.list(h.id)).toEqual([
      expect.objectContaining({ startDate: '2026-11-20', endDate: '2026-11-24' }),
    ]);
    expect(repos.habitPauses.isPaused(h.id)).toBe(false);

    repos.habitPauses.pause(h.id, '2026-11-28');
    repos.habitPauses.resume(h.id, '2026-11-28'); // same day: the pause disappears
    expect(repos.habitPauses.list(h.id)).toHaveLength(1);
  });

  it('archives and restores habits', () => {
    const { repos } = setup();
    const h = repos.habits.create({ name: 'Read', startDate: '2026-11-01' });
    repos.habits.archive(h.id);
    expect(repos.habits.listActive()).toEqual([]);
    expect(repos.habits.listArchived().map((x) => x.id)).toEqual([h.id]);
    repos.habits.unarchive(h.id);
    expect(repos.habits.listActive().map((x) => x.id)).toEqual([h.id]);
  });
});

describe('review records', () => {
  it('finds tasks completed in the period and habits that existed in it', () => {
    const { repos } = setup();
    const t = repos.tasks.create({ title: 'Essay', date: '2026-11-28' });
    repos.tasks.complete(t.id); // test clock: 2026-11-28T09:00Z
    repos.tasks.create({ title: 'Open' });
    expect(
      repos.reviews
        .tasksCompletedBetween('2026-11-28T00:00:00Z', '2026-11-29T00:00:00Z')
        .map((x) => x.title),
    ).toEqual(['Essay']);
    expect(
      repos.reviews.tasksCompletedBetween('2026-11-29T00:00:00Z', '2026-11-30T00:00:00Z'),
    ).toEqual([]);
    repos.habits.create({ name: 'Old', startDate: '2026-10-01' });
    repos.habits.create({ name: 'Future', startDate: '2026-12-05' });
    expect(repos.reviews.habitsActiveIn('2026-11-30').map((h) => h.name)).toEqual(['Old']);
  });
});

describe('backups across the schema change', () => {
  it('restores a schema-1 backup (goals without completed_at) into the new schema', () => {
    const source = setup();
    const goal = source.repos.goals.create({ name: 'Read 12 books' });
    const backup = exportBackup(source.db, '0.1.0', '2026-11-28T09:00:00.000Z');
    // Simulate a backup made before migration 0001: schema 1, no completedAt in goal rows.
    const old = {
      ...backup,
      schemaVersion: 1,
      tables: {
        ...backup.tables,
        goals: backup.tables.goals!.map(({ completedAt: _drop, ...row }) => row),
      },
    };
    const check = validateBackup(JSON.stringify(old));
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    const target = setup();
    restoreBackup(target.db, check.backup, 'guest');
    expect(target.repos.goals.get(goal.id)).toMatchObject({
      name: 'Read 12 books',
      completedAt: null,
    });
  });
});

describe('reminders and notification settings (Phase 7)', () => {
  it('set replaces offsets with tombstones; settings fall back to defaults', () => {
    const { repos } = setup();
    const t = repos.tasks.create({ title: 'Essay' });
    repos.reminders.set('task', t.id, [10, 0, 10]);
    expect(repos.reminders.offsets('task', t.id)).toEqual([0, 10]);
    repos.reminders.set('task', t.id, [30]);
    expect(repos.reminders.offsets('task', t.id)).toEqual([30]);
    repos.reminders.set('task', t.id, [0, 30]);
    expect(repos.reminders.offsets('task', t.id)).toEqual([0, 30]);
    expect(repos.reminders.byEntity('task', [t.id]).get(t.id)?.sort()).toEqual([0, 30]);

    expect(repos.notificationSettings.all().planning).toEqual({ enabled: false, time: '08:00' });
    repos.notificationSettings.set('planning', { enabled: true, time: '07:30' });
    repos.notificationSettings.set('planning', { time: '07:45' });
    expect(repos.notificationSettings.all().planning).toEqual({ enabled: true, time: '07:45' });
    expect(() => repos.notificationSettings.set('planning', { time: '25:00' })).toThrow();
  });
});
