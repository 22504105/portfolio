import { expandEvent } from '@/domain/recurrence';
import { exportBackup, restoreBackup, validateBackup, SCHEMA_VERSION } from '@/services/backup';
import { completeOnboarding } from '@/features/onboarding/complete';

import { createTestContext, createTestDb } from '../helpers/db';

const BERLIN = 'Europe/Berlin';

function setup(userId = 'guest') {
  const { db, sqlite } = createTestDb();
  return { db, sqlite, ...createTestContext(db, userId) };
}

describe('recurring tasks (series model)', () => {
  it('completing creates the next occurrence with the same series; Undo removes it', () => {
    const { repos } = setup();
    const task = repos.tasks.create({
      title: 'Water plants',
      date: '2026-11-28',
      rrule: 'FREQ=WEEKLY;BYDAY=SA,WE;COUNT=3',
    });
    expect(task.seriesId).not.toBeNull();
    repos.subtasks.add({ taskId: task.id, title: 'Balcony' });

    const { nextId } = repos.tasks.complete(task.id);
    const next = repos.tasks.get(nextId!)!;
    expect(next).toMatchObject({
      date: '2026-12-02',
      status: 'todo',
      seriesId: task.seriesId,
      rrule: 'FREQ=WEEKLY;BYDAY=WE,SA;COUNT=2',
    });
    expect(repos.subtasks.list(next.id).map((s) => s.title)).toEqual(['Balcony']);

    repos.tasks.reopen(task.id, nextId);
    expect(repos.tasks.get(task.id)?.status).toBe('todo');
    expect(repos.tasks.get(nextId!)).toBeUndefined();
  });

  it('the last occurrence of a counted series has no successor', () => {
    const { repos } = setup();
    const task = repos.tasks.create({
      title: 'Last',
      date: '2026-11-28',
      rrule: 'FREQ=DAILY;COUNT=1',
    });
    expect(repos.tasks.complete(task.id).nextId).toBeNull();
  });

  it('keeps the time of day for a timed recurring task', () => {
    const { repos } = setup();
    const start = new Date(2026, 10, 28, 9, 30).toISOString();
    const end = new Date(2026, 10, 28, 10, 0).toISOString();
    const task = repos.tasks.create({
      title: 'Standup',
      date: '2026-11-28',
      startAt: start,
      endAt: end,
      rrule: 'FREQ=DAILY',
    });
    const next = repos.tasks.get(repos.tasks.complete(task.id).nextId!)!;
    expect(next.date).toBe('2026-11-29');
    expect(new Date(next.startAt!).getHours()).toBe(9);
    expect(new Date(next.startAt!).getMinutes()).toBe(30);
  });
});

describe('reschedule, slot, duplicate, reorder', () => {
  it('reschedules with Undo and moves to the Inbox', () => {
    const { repos } = setup();
    const task = repos.tasks.create({ title: 'Read', date: '2026-11-28' });
    const previous = repos.tasks.reschedule(task.id, '2026-11-29')!;
    expect(repos.tasks.get(task.id)?.date).toBe('2026-11-29');
    repos.tasks.restoreSchedule(task.id, previous);
    expect(repos.tasks.get(task.id)?.date).toBe('2026-11-28');
    repos.tasks.reschedule(task.id, null);
    expect(repos.tasks.listInbox().map((t) => t.id)).toEqual([task.id]);
  });

  it('puts an inbox task into a time slot using its duration', () => {
    const { repos } = setup();
    const task = repos.tasks.create({ title: 'Essay', durationMinutes: 90 });
    const slotted = repos.tasks.setSlot(task.id, '2026-11-30', '14:00')!;
    expect(slotted.date).toBe('2026-11-30');
    expect(new Date(slotted.startAt!).getHours()).toBe(14);
    expect(Date.parse(slotted.endAt!) - Date.parse(slotted.startAt!)).toBe(90 * 60_000);
  });

  it('duplicates a completed task as a new to-do with its subtasks', () => {
    const { repos } = setup();
    const task = repos.tasks.create({ title: 'Pack', date: '2026-11-28', priority: 'high' });
    repos.subtasks.add({ taskId: task.id, title: 'Passport' });
    repos.tasks.complete(task.id);
    const copy = repos.tasks.duplicate(task.id)!;
    expect(copy).toMatchObject({
      title: 'Pack',
      priority: 'high',
      status: 'todo',
      completedAt: null,
    });
    expect(copy.id).not.toBe(task.id);
    expect(repos.subtasks.list(copy.id)).toHaveLength(1);
  });

  it('stores a new manual order', () => {
    const { repos } = setup();
    const a = repos.tasks.create({ title: 'A', date: '2026-11-28', sortOrder: 0 });
    const b = repos.tasks.create({ title: 'B', date: '2026-11-28', sortOrder: 1 });
    repos.tasks.setSortOrders([
      { id: b.id, sortOrder: 0 },
      { id: a.id, sortOrder: 1 },
    ]);
    expect(repos.tasks.listForDay('2026-11-28').map((t) => t.title)).toEqual(['B', 'A']);
  });
});

describe('events with exceptions and the three edit modes', () => {
  const weekly = {
    title: 'Lecture',
    startAt: '2026-03-23T08:00:00.000Z', // Monday 09:00 Berlin
    endAt: '2026-03-23T09:00:00.000Z',
    timezone: BERLIN,
    rrule: 'FREQ=WEEKLY',
  };
  const second = {
    originalStartAt: '2026-03-30T07:00:00.000Z',
    startAt: '2026-03-30T07:00:00.000Z',
    endAt: '2026-03-30T08:00:00.000Z',
  };
  const occurrences = (repos: ReturnType<typeof setup>['repos']) => {
    const from = '2026-03-20T00:00:00.000Z';
    const to = '2026-04-20T00:00:00.000Z';
    const rows = repos.events.listForRange(from, to);
    const exceptions = repos.events.listExceptions(rows.map((r) => r.id));
    return rows.flatMap((e) =>
      expandEvent(
        e,
        exceptions.filter((x) => x.eventId === e.id),
        from,
        to,
      ),
    );
  };

  it('"this event" changes one occurrence only', () => {
    const { repos } = setup();
    const e = repos.events.create(weekly);
    repos.events.editOccurrence(e.id, second, { title: 'Guest lecture' }, 'this');
    expect(occurrences(repos).map((o) => o.title)).toEqual([
      'Lecture',
      'Guest lecture',
      'Lecture',
      'Lecture',
    ]);
  });

  it('"this and following" splits the series', () => {
    const { repos } = setup();
    const e = repos.events.create(weekly);
    const newId = repos.events.editOccurrence(e.id, second, { title: 'Seminar' }, 'following');
    expect(newId).not.toBe(e.id);
    expect(repos.events.get(e.id)?.rrule).toBe('FREQ=WEEKLY;UNTIL=20260329');
    expect(occurrences(repos).map((o) => o.title)).toEqual([
      'Lecture',
      'Seminar',
      'Seminar',
      'Seminar',
    ]);
  });

  it('"all events" with a new time moves every occurrence', () => {
    const { repos } = setup();
    const e = repos.events.create(weekly);
    repos.events.editOccurrence(
      e.id,
      second,
      { startAt: '2026-03-30T08:00:00.000Z', endAt: '2026-03-30T09:00:00.000Z' },
      'all',
    );
    // Every occurrence is now at 10:00 Berlin (UTC+1 → 09:00Z, UTC+2 → 08:00Z).
    expect(occurrences(repos).map((o) => o.startAt)).toEqual([
      '2026-03-23T09:00:00.000Z',
      '2026-03-30T08:00:00.000Z',
      '2026-04-06T08:00:00.000Z',
      '2026-04-13T08:00:00.000Z',
    ]);
  });

  it('deletes one occurrence (with Undo), the following ones, or the series (with Undo)', () => {
    const { repos } = setup();
    const e = repos.events.create(weekly);
    repos.events.deleteOccurrence(e.id, second.originalStartAt, 'this');
    expect(occurrences(repos)).toHaveLength(3);
    repos.events.uncancelOccurrence(e.id, second.originalStartAt);
    expect(occurrences(repos)).toHaveLength(4);

    repos.events.deleteOccurrence(e.id, '2026-04-06T07:00:00.000Z', 'following');
    expect(occurrences(repos)).toHaveLength(2);

    repos.events.editOccurrence(e.id, second, { title: 'Kept' }, 'this');
    repos.events.deleteOccurrence(e.id, second.originalStartAt, 'all');
    expect(occurrences(repos)).toHaveLength(0);
    repos.events.restore(e.id);
    expect(occurrences(repos).map((o) => o.title)).toEqual(['Lecture', 'Kept']);
  });

  it('duplicates an event', () => {
    const { repos } = setup();
    const e = repos.events.create({ ...weekly, rrule: null });
    const copy = repos.events.duplicate(e.id)!;
    expect(copy.id).not.toBe(e.id);
    expect(occurrences(repos)).toHaveLength(2);
  });
});

describe('daily reflections and deadlines', () => {
  it('keeps one reflection per day and lists the newest first', () => {
    const { repos } = setup();
    repos.reflections.save('2026-11-27', { mood: 3, gratitude: 'Tea' });
    repos.reflections.save('2026-11-28', { mood: 5, energy: 4 });
    repos.reflections.save('2026-11-28', { mood: 4, energy: 4, notes: 'Calm' });
    expect(repos.reflections.get('2026-11-28')).toMatchObject({ mood: 4, notes: 'Calm' });
    expect(repos.reflections.listRecent().map((r) => r.date)).toEqual(['2026-11-28', '2026-11-27']);
    repos.reflections.remove('2026-11-27');
    repos.reflections.save('2026-11-27', { mood: 2 });
    expect(repos.reflections.listRecent()).toHaveLength(2);
    expect(() => repos.reflections.save('2026-11-26', { mood: 6 })).toThrow();
  });

  it('queries project and goal deadlines from their own tables (empty until Phases 3–4)', () => {
    const { repos, sqlite } = setup();
    expect(repos.deadlines.listBetween('2026-11-01', '2026-12-31')).toEqual([]);
    sqlite
      .prepare(
        "INSERT INTO projects (id, user_id, created_at, updated_at, name, deadline, status) VALUES ('p1','guest','x','x','Portfolio','2026-12-10','in_progress'), ('p2','guest','x','x','Done','2026-12-11','completed')",
      )
      .run();
    sqlite
      .prepare(
        "INSERT INTO goals (id, user_id, created_at, updated_at, name, target_date) VALUES ('g1','guest','x','x','Run 10k','2026-12-01')",
      )
      .run();
    expect(repos.deadlines.listBetween('2026-11-01', '2026-12-31')).toEqual([
      { kind: 'goal', id: 'g1', title: 'Run 10k', date: '2026-12-01' },
      { kind: 'project', id: 'p1', title: 'Portfolio', date: '2026-12-10' },
    ]);
  });
});

describe('JSON backup', () => {
  function fill(repos: ReturnType<typeof setup>['repos']) {
    completeOnboarding(
      repos,
      {
        name: 'Katya',
        language: 'ru',
        interests: ['music'],
        weekStart: 1,
        timeFormat: '24h',
        plannerStart: '06:00',
        plannerEnd: '23:00',
        currency: 'EUR',
      },
      { interest: (k) => k, habit: (k) => k },
      '2026-11-28T10:00:00.000Z',
    );
    const task = repos.tasks.create({
      title: 'Read',
      date: '2026-11-28',
      categoryId: repos.categories.list('task')[0].id,
    });
    repos.subtasks.add({ taskId: task.id, title: 'Chapter 1' });
    const e = repos.events.create({
      title: 'Lecture',
      startAt: '2026-03-23T08:00:00.000Z',
      endAt: '2026-03-23T09:00:00.000Z',
      timezone: BERLIN,
      rrule: 'FREQ=WEEKLY',
    });
    repos.events.deleteOccurrence(e.id, '2026-03-30T07:00:00.000Z', 'this');
    const habit = repos.habits.create({ name: 'Water', startDate: '2026-11-01' });
    repos.habitLogs.set({ habitId: habit.id, logDate: '2026-11-28', quantity: 1 });
    repos.reflections.save('2026-11-28', { mood: 4 });
    const gone = repos.tasks.create({ title: 'Deleted' });
    repos.tasks.remove(gone.id);
  }

  it('round-trips: export → validate → restore into another database gives the same data', () => {
    const source = setup('guest');
    fill(source.repos);
    const backup = exportBackup(source.db, '0.1.0', '2026-11-28T12:00:00.000Z');
    const text = JSON.stringify(backup);

    const check = validateBackup(text);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.summary.counts).toMatchObject({
      tasks: 1,
      task_subtasks: 1,
      event_exceptions: 1,
      habit_logs: 1,
    });

    const target = setup('user-b');
    target.repos.tasks.create({ title: 'Will be replaced', date: '2026-11-28' });
    restoreBackup(target.db, check.backup, 'user-b');

    const again = exportBackup(target.db, '0.1.0', '2026-11-28T12:00:00.000Z');
    const strip = (b: typeof backup) =>
      JSON.stringify(
        Object.fromEntries(
          Object.entries(b.tables).map(([k, rows]) => [
            k,
            rows!.map((r) => ({ ...r, userId: 'x' })),
          ]),
        ),
      );
    expect(strip(again)).toBe(strip(backup));
    expect(target.repos.tasks.listForDay('2026-11-28').map((t) => t.title)).toEqual(['Read']);
    expect(target.repos.profiles.getOrCreate().userId).toBe('user-b');
    expect(target.repos.tasks.listInbox()).toEqual([]); // the deleted task was not exported
  });

  it('rejects files that are not valid backups, before touching anything', () => {
    const { db, repos } = setup();
    fill(repos);
    const good = exportBackup(db, '0.1.0', 'now');
    expect(validateBackup('{nope')).toMatchObject({ ok: false, reason: 'notJson' });
    expect(validateBackup('{"hello":1}')).toMatchObject({ ok: false, reason: 'notBackup' });
    expect(
      validateBackup(JSON.stringify({ ...good, schemaVersion: SCHEMA_VERSION + 1 })),
    ).toMatchObject({
      ok: false,
      reason: 'newerVersion',
    });
    const unknownTable = { ...good, tables: { ...good.tables, secrets: [] } };
    expect(validateBackup(JSON.stringify(unknownTable))).toMatchObject({
      ok: false,
      reason: 'invalid',
    });
    const badColumn = {
      ...good,
      tables: { ...good.tables, tasks: [{ ...good.tables.tasks![0], evil: 1 }] },
    };
    expect(validateBackup(JSON.stringify(badColumn))).toMatchObject({
      ok: false,
      reason: 'invalid',
    });
    const missing = { ...good, tables: { ...good.tables } };
    delete missing.tables.habits;
    expect(validateBackup(JSON.stringify(missing))).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('rolls back completely when a restore fails half-way', () => {
    const source = setup();
    fill(source.repos);
    const backup = exportBackup(source.db, '0.1.0', 'now');
    // A subtask pointing at a task that does not exist: the foreign key fails at commit.
    backup.tables.task_subtasks = [{ ...backup.tables.task_subtasks![0], taskId: 'missing' }];

    const target = setup();
    target.repos.tasks.create({ title: 'Mine', date: '2026-11-28' });
    expect(() => restoreBackup(target.db, backup, 'guest')).toThrow();
    expect(target.repos.tasks.listForDay('2026-11-28').map((t) => t.title)).toEqual(['Mine']);
  });
});
