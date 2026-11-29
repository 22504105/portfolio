import { planNotifications, type Labels } from '@/domain/notifications';
import { budgetRatios, gatherPlanInput } from '@/services/notificationPlan';

import { createTestContext, createTestDb } from '../helpers/db';

const labels: Labels = {
  eventStarts: (t) => t,
  taskStarts: (t) => t,
  projectDeadline: (t) => t,
  goalDeadline: (t) => t,
  habit: (n) => n,
  planningTitle: 'p',
  planningBody: 'p',
  reflectionTitle: 'r',
  reflectionBody: 'r',
  weeklyTitle: 'w',
  weeklyBody: 'w',
  appName: 'ÉTOILE',
  genericBody: 'g',
};
const prefs = {
  weekStart: 1,
  quietHoursStart: null,
  quietHoursEnd: null,
  notificationPrivacy: false,
};
const NOW = Date.parse('2026-11-28T06:00:00.000Z'); // Saturday 09:00 in Minsk

describe('notification plan from the database', () => {
  it('collects events, timed tasks, deadlines and due habits with their reminders', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    const lecture = repos.events.create({
      title: 'Lecture',
      startAt: '2026-11-28T09:00:00.000Z',
      endAt: '2026-11-28T10:00:00.000Z',
      timezone: 'Europe/Minsk',
      rrule: 'FREQ=DAILY;COUNT=3',
    });
    repos.reminders.set('event', lecture.id, [15]);
    repos.events.create({
      title: 'No reminder',
      startAt: '2026-11-28T11:00:00.000Z',
      endAt: '2026-11-28T12:00:00.000Z',
      timezone: 'Europe/Minsk',
    });
    const essay = repos.tasks.create({
      title: 'Essay',
      date: '2026-11-29',
      startAt: '2026-11-29T08:00:00.000Z',
    });
    repos.reminders.set('task', essay.id, [0]);
    const done = repos.tasks.create({
      title: 'Done',
      date: '2026-11-29',
      startAt: '2026-11-29T09:00:00.000Z',
    });
    repos.reminders.set('task', done.id, [0]);
    repos.tasks.complete(done.id);
    repos.projects.create({ name: 'Zine', deadline: '2026-12-01' });
    const read = repos.habits.create({
      name: 'Read',
      startDate: '2026-11-01',
      reminderTime: '20:00',
    });
    repos.habitLogs.set({ habitId: read.id, logDate: '2026-11-28', quantity: 1 }); // done today

    const plan = planNotifications(gatherPlanInput(repos, prefs, NOW, 'Europe/Minsk', labels));
    const keys = plan.map((p) => p.key.split(':').slice(0, 2).join(':'));
    expect(keys.filter((k) => k === `events:${lecture.id}`)).toHaveLength(3); // three occurrences
    expect(keys).toContain(`tasks:${essay.id}`);
    expect(keys).not.toContain(`tasks:${done.id}`);
    expect(plan.some((p) => p.category === 'projects' && p.title === 'Zine')).toBe(true);
    const habitDays = plan.filter((p) => p.category === 'habits').map((p) => p.key.split(':')[2]);
    expect(habitDays[0]).toBe('2026-11-29'); // today already done → starts tomorrow
    expect(plan.some((p) => p.title === 'No reminder')).toBe(false);
  });

  it('reports how much of each budget is used this month', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db);
    repos.budgets.create({
      categoryId: null,
      amountMinor: 10000,
      currency: 'EUR',
      startMonth: '2026-11',
    });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 8500,
      currency: 'EUR',
      occurredOn: '2026-11-20',
    });
    expect(budgetRatios(repos, '2026-11-28', 'Monthly')).toEqual([
      expect.objectContaining({ name: 'Monthly', ratio: 0.85 }),
    ]);
  });
});
