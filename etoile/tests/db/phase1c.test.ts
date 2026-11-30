import { asc } from 'drizzle-orm';

import { seedDemoData } from '@/db/demo/seed';
import { syncOutbox } from '@/db/schema';
import { dailyCompletion } from '@/domain/completion';
import { createTodayActions } from '@/features/today/actions';
import { completeOnboarding } from '@/features/onboarding/complete';
import { defaultHabitForm, habitFormToInput } from '@/features/habits/habitValues';
import { defaultTaskForm, taskFormToInput } from '@/features/tasks/taskValues';
import { habitFormSchema, taskFormSchema } from '@/validation';

import { createTestContext, createTestDb } from '../helpers/db';

const labels = {
  interest: (key: string) => `I:${key}`,
  habit: (key: string) => `H:${key}`,
};

const draft = {
  name: '  Katya ',
  language: 'ru' as const,
  interests: ['music', 'career'],
  weekStart: 0,
  timeFormat: '12h' as const,
  plannerStart: '07:00',
  plannerEnd: '22:00',
  currency: 'BYN',
};

describe('completeOnboarding', () => {
  it('saves profile, preferences, categories and marks onboarding done', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    expect(repos.preferences.get().onboardedAt).toBeNull();

    completeOnboarding(repos, draft, labels, '2026-11-28T10:00:00.000Z');

    expect(repos.profiles.getOrCreate().displayName).toBe('Katya');
    const prefs = repos.preferences.get();
    expect(prefs).toMatchObject({
      language: 'ru',
      weekStart: 0,
      timeFormat: '12h',
      plannerStart: '07:00',
      plannerEnd: '22:00',
      currency: 'BYN',
      interests: ['music', 'career'],
      onboardedAt: '2026-11-28T10:00:00.000Z',
    });
    expect(repos.categories.list('project').map((c) => c.name)).toEqual(['I:music', 'I:career']);
    expect(repos.categories.list('idea')).toHaveLength(2);
    expect(repos.categories.list('task')).toHaveLength(2);
    expect(repos.categories.list('habit').map((c) => c.name)).toEqual([
      'H:wellness',
      'H:study',
      'H:creative',
      'H:health',
      'H:personal',
    ]);
  });

  it('is safe to repeat (no duplicate categories) and writes outbox entries', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    completeOnboarding(repos, draft, labels, '2026-11-28T10:00:00.000Z');
    completeOnboarding(repos, draft, labels, '2026-11-28T10:05:00.000Z');
    expect(repos.categories.list('project')).toHaveLength(2);
    expect(repos.categories.list('habit')).toHaveLength(5);
    const tables = new Set(
      db
        .select()
        .from(syncOutbox)
        .orderBy(asc(syncOutbox.seq))
        .all()
        .map((r) => r.tableName),
    );
    expect([...tables].sort()).toEqual(['categories', 'profiles', 'user_preferences']);
  });
});

describe('task form → repository', () => {
  it('creates an untimed task for today', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const values = taskFormSchema.parse({ ...defaultTaskForm({}, 'medium'), title: ' Read ' });
    const task = repos.tasks.create(taskFormToInput(values, '2026-11-28', 0));
    expect(task).toMatchObject({
      title: 'Read',
      date: '2026-11-28',
      startAt: null,
      priority: 'medium',
    });
  });

  it('creates a timed task tomorrow with an end time from the duration', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const values = taskFormSchema.parse({
      ...defaultTaskForm({}, 'medium'),
      title: 'Call',
      dateMode: 'tomorrow',
      time: '14:00',
      durationMinutes: 45,
      priority: 'urgent',
    });
    const task = repos.tasks.create(taskFormToInput(values, '2026-11-28', 0));
    expect(task.date).toBe('2026-11-29');
    expect(new Date(task.startAt!).getHours()).toBe(14);
    expect(new Date(task.endAt!).getTime() - new Date(task.startAt!).getTime()).toBe(45 * 60_000);
  });

  it('puts a task in the Inbox when asked, and rejects a time without a day', () => {
    const inbox = taskFormSchema.parse({
      ...defaultTaskForm({ date: 'inbox' }, 'low'),
      title: 'Later',
    });
    expect(taskFormToInput(inbox, '2026-11-28', 0).date).toBeNull();
    expect(taskFormSchema.safeParse({ ...inbox, time: '10:00' }).success).toBe(false);
    expect(taskFormSchema.safeParse({ ...inbox, dateMode: 'pick', pickedDate: null }).success).toBe(
      false,
    );
    expect(taskFormSchema.safeParse({ ...inbox, title: '   ' }).success).toBe(false);
  });
});

describe('habit form → repository', () => {
  it('stores only the fields that apply', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const values = habitFormSchema.parse({
      ...defaultHabitForm({ name: 'Water' }, '2026-11-28'),
      trackingType: 'count',
      target: '8',
      unit: 'glasses',
      frequencyType: 'times_per_week',
      timesPerWeek: 4,
    });
    const habit = repos.habits.create(habitFormToInput(values));
    expect(habit).toMatchObject({
      name: 'Water',
      trackingType: 'count',
      targetQuantity: 8,
      unit: 'glasses',
      frequencyType: 'times_per_week',
      timesPerWeek: 4,
      weekdays: null,
      reminderTime: null,
    });
  });

  it('requires a target for count / duration and a weekday for selected days', () => {
    const base = defaultHabitForm({ name: 'Sketch' }, '2026-11-28');
    expect(
      habitFormSchema.safeParse({ ...base, trackingType: 'duration', target: '' }).success,
    ).toBe(false);
    expect(
      habitFormSchema.safeParse({ ...base, trackingType: 'duration', target: '0' }).success,
    ).toBe(false);
    expect(
      habitFormSchema.safeParse({ ...base, frequencyType: 'weekdays', weekdays: 0 }).success,
    ).toBe(false);
    expect(habitFormSchema.safeParse(base).success).toBe(true);
  });
});

describe('Today actions with Undo', () => {
  const noop = { success: jest.fn(), selection: jest.fn() };

  it('completes a task and Undo reopens it', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const toast = jest.fn();
    const actions = createTodayActions({ repos, toast, feedback: noop, day: '2026-11-28' });
    const task = repos.tasks.create({ title: 'Read', date: '2026-11-28' });

    actions.setTaskDone(task, true);
    expect(repos.tasks.get(task.id)?.status).toBe('completed');
    expect(noop.success).toHaveBeenCalled();
    const { onUndo } = toast.mock.calls[0][0];
    onUndo();
    expect(repos.tasks.get(task.id)).toMatchObject({ status: 'todo', completedAt: null });
  });

  it('toggles a done habit with Undo, and logs quantities (0 clears)', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const toast = jest.fn();
    const day = '2026-11-28';
    const actions = createTodayActions({ repos, toast, feedback: noop, day });
    const habit = repos.habits.create({ name: 'Read', startDate: day });

    actions.toggleHabit(habit, false);
    expect(repos.habitLogs.listForDay(day)).toHaveLength(1);
    toast.mock.calls[0][0].onUndo();
    expect(repos.habitLogs.listForDay(day)).toHaveLength(0);

    const water = repos.habits.create({
      name: 'Water',
      trackingType: 'count',
      targetQuantity: 8,
      startDate: day,
    });
    actions.setHabitQuantity(water, 5);
    expect(repos.habitLogs.listForDay(day)[0].quantity).toBe(5);
    actions.setHabitQuantity(water, 0);
    expect(repos.habitLogs.listForDay(day)).toHaveLength(0);
  });
});

describe('demo data (development only)', () => {
  it('seeds a separate demo database once, with a full Today', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db, 'demo');
    const today = '2026-11-28';
    expect(seedDemoData(repos, today, labels, '2026-11-28T08:00:00.000Z')).toBe(true);
    expect(seedDemoData(repos, today, labels, '2026-11-28T08:00:00.000Z')).toBe(false);

    expect(repos.profiles.getOrCreate()).toMatchObject({ displayName: 'Emma', userId: 'demo' });
    const dayTasks = repos.tasks.listForDay(today);
    expect(dayTasks.length).toBeGreaterThanOrEqual(7);
    const habits = repos.habits.listActive().map((habit) => ({
      habit,
      logs: repos.habitLogs.listForHabit(habit.id, '2026-11-01', today),
      pauses: [],
    }));
    const completion = dailyCompletion(today, dayTasks, habits, 1);
    expect(completion!.planned).toBeGreaterThan(completion!.done);
    expect(completion!.done).toBeGreaterThan(0);
  });

  it('fills every section, in Russian too', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db, 'demo');
    const today = '2026-11-30';
    seedDemoData(repos, today, labels, '2026-11-30T08:00:00.000Z', 'ru');
    expect(repos.projects.list()).toHaveLength(3);
    expect(repos.notes.list()).toHaveLength(3);
    expect(repos.journal.list()).toHaveLength(4);
    expect(repos.ideas.list()).toHaveLength(3);
    const money = repos.transactions.list({}, 1000);
    expect(money.length).toBeGreaterThan(60);
    expect(money.some((x) => x.kind === 'income' && x.description === 'Зарплата')).toBe(true);
    expect(money.every((x) => x.occurredOn <= today)).toBe(true);
    expect(repos.tasks.listForDay(today).some((x) => x.title === 'Продукты на выходные')).toBe(
      true,
    );
  });
});
