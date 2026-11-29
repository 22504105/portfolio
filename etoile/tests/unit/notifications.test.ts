import {
  applyQuietHours,
  budgetAlerts,
  CATEGORY_DEFAULTS,
  diffSchedule,
  planNotifications,
  scheduleId,
  type Labels,
  type PlanInput,
  shouldAskBackgroundWork,
} from '@/domain/notifications';
import { fromWall, toWall } from '@/domain/recurrence';

const TZ = 'Europe/Minsk';
const ms = (day: string, hh: number, mm = 0) => fromWall({ day, hour: hh, minute: mm }, TZ);
const wall = (t: number) => {
  const w = toWall(t, TZ);
  return `${w.day} ${String(w.hour).padStart(2, '0')}:${String(w.minute).padStart(2, '0')}`;
};

const labels: Labels = {
  eventStarts: (t, m) => `${t} in ${m}`,
  taskStarts: (t, m) => `${t} task in ${m}`,
  projectDeadline: (t) => `${t} due`,
  goalDeadline: (t) => `${t} target`,
  habit: (n) => `Time for ${n}`,
  planningTitle: 'Plan',
  planningBody: 'Plan your day',
  reflectionTitle: 'Reflect',
  reflectionBody: 'How was today?',
  weeklyTitle: 'Week',
  weeklyBody: 'Your week',
  appName: 'ÉTOILE',
  genericBody: 'You have a reminder',
};

function input(over: Partial<PlanInput> = {}): PlanInput {
  return {
    now: ms('2026-11-30', 8), // Monday 08:00
    timeZone: TZ,
    horizonDays: 7,
    weekStart: 1,
    settings: { ...CATEGORY_DEFAULTS },
    quietHours: null,
    privacy: false,
    labels,
    events: [],
    tasks: [],
    deadlines: [],
    habits: [],
    reflectedDays: [],
    ...over,
  };
}

describe('quiet hours (SPEC §16)', () => {
  const night = { start: '22:00', end: '07:00' };
  it('moves a reminder inside an overnight window to its end, the next morning when needed', () => {
    expect(wall(applyQuietHours(ms('2026-11-30', 23, 30), night, TZ))).toBe('2026-12-01 07:00');
    expect(wall(applyQuietHours(ms('2026-12-01', 5), night, TZ))).toBe('2026-12-01 07:00');
  });
  it('leaves reminders outside the window and handles daytime windows and empty windows', () => {
    expect(wall(applyQuietHours(ms('2026-11-30', 7), night, TZ))).toBe('2026-11-30 07:00');
    expect(wall(applyQuietHours(ms('2026-11-30', 13), { start: '12:00', end: '14:00' }, TZ))).toBe(
      '2026-11-30 14:00',
    );
    expect(applyQuietHours(ms('2026-11-30', 23), { start: '22:00', end: '22:00' }, TZ)).toBe(
      ms('2026-11-30', 23),
    );
    expect(applyQuietHours(ms('2026-11-30', 23), null, TZ)).toBe(ms('2026-11-30', 23));
  });
});

describe('planning reminders', () => {
  it('events and tasks fire at start minus each offset; past ones are skipped', () => {
    const plan = planNotifications(
      input({
        events: [
          { id: 'e1', title: 'Lecture', startMs: ms('2026-11-30', 10), offsets: [15, 0, 15] },
        ],
        tasks: [{ id: 't1', title: 'Essay', startMs: ms('2026-11-30', 8, 5), offsets: [10] }],
      }),
    );
    expect(plan.map((p) => [p.category, wall(p.fireAt), p.body])).toEqual([
      ['events', '2026-11-30 09:45', 'Lecture in 15'],
      ['events', '2026-11-30 10:00', 'Lecture in 0'],
    ]);
  });

  it('deadlines at the category time, habits on due days, routines daily, weekly review on the last day of the week', () => {
    const plan = planNotifications(
      input({
        settings: {
          ...CATEGORY_DEFAULTS,
          planning: { enabled: true, time: '08:30' },
          reflection: { enabled: true, time: '21:00' },
          weekly_review: { enabled: true, time: '19:00' },
        },
        deadlines: [{ kind: 'project', id: 'p1', title: 'Zine', date: '2026-12-02' }],
        habits: [{ id: 'h1', name: 'Read', time: '20:00', dueDays: ['2026-11-30', '2026-12-01'] }],
        reflectedDays: ['2026-11-30'],
        horizonDays: 7,
      }),
    );
    const of = (c: string) => plan.filter((p) => p.category === c).map((p) => wall(p.fireAt));
    expect(of('projects')).toEqual(['2026-12-02 09:00']);
    expect(of('habits')).toEqual(['2026-11-30 20:00', '2026-12-01 20:00']);
    expect(of('planning')[0]).toBe('2026-11-30 08:30');
    expect(of('reflection')[0]).toBe('2026-12-01 21:00'); // today already reflected
    expect(of('weekly_review')).toEqual(['2026-12-06 19:00']); // Sunday when weeks start Monday
  });

  it('a disabled category plans nothing; quiet hours apply; the plan is capped and sorted', () => {
    const plan = planNotifications(
      input({
        settings: { ...CATEGORY_DEFAULTS, events: { enabled: false, time: null } },
        quietHours: { start: '22:00', end: '07:00' },
        events: [{ id: 'e1', title: 'X', startMs: ms('2026-11-30', 12), offsets: [0] }],
        tasks: Array.from({ length: 80 }, (_, i) => ({
          id: `t${i}`,
          title: `T${i}`,
          startMs: ms('2026-11-30', 23) + i * 60_000,
          offsets: [0],
        })),
      }),
    );
    expect(plan.some((p) => p.category === 'events')).toBe(false);
    expect(plan).toHaveLength(60);
    expect(wall(plan[0].fireAt)).toBe('2026-12-01 07:00');
  });

  it('weekly review follows the week start (Sunday-first weeks end on Saturday)', () => {
    const plan = planNotifications(
      input({
        weekStart: 0,
        settings: { ...CATEGORY_DEFAULTS, weekly_review: { enabled: true, time: '19:00' } },
      }),
    );
    expect(plan.filter((p) => p.category === 'weekly_review').map((p) => wall(p.fireAt))).toEqual([
      '2026-12-05 19:00',
    ]);
  });
});

describe('budget alerts', () => {
  const l = { near: (n: string) => `${n} near`, over: (n: string) => `${n} over`, title: 'Budget' };
  it('alerts once at 80 % and once at 100 % per month; privacy hides the details', () => {
    const budgets = [
      { id: 'b1', name: 'Food', ratio: 0.85 },
      { id: 'b2', name: 'Fun', ratio: 1.2 },
      { id: 'b3', name: 'Rent', ratio: 0.5 },
    ];
    const first = budgetAlerts(budgets, '2026-11', new Set(), l, { on: false, genericBody: 'g' });
    expect(first.map((a) => [a.key, a.body])).toEqual([
      ['budget:b1:2026-11:80', 'Food near'],
      ['budget:b2:2026-11:100', 'Fun over'],
    ]);
    expect(
      budgetAlerts(budgets, '2026-11', new Set(first.map((a) => a.key)), l, {
        on: false,
        genericBody: 'g',
      }),
    ).toEqual([]);
    expect(
      budgetAlerts(budgets, '2026-11', new Set(), l, { on: true, genericBody: 'g' })[0].body,
    ).toBe('g');
  });
});

describe('reconciliation', () => {
  it('cancels what is no longer planned and schedules only what is missing', () => {
    const planned = planNotifications(
      input({
        events: [{ id: 'e1', title: 'Lecture', startMs: ms('2026-11-30', 10), offsets: [15, 0] }],
      }),
    );
    const scheduled = [{ notificationId: scheduleId(planned[0]) }, { notificationId: 'old@1#x' }];
    const d = diffSchedule(planned, scheduled);
    expect(d.cancel).toEqual(['old@1#x']);
    expect(d.schedule.map((p) => p.key)).toEqual([planned[1].key]);
  });

  it('a renamed record or a moved time gets a new identity (the old notification is replaced)', () => {
    const base = { key: 'tasks:t1:1:0', fireAt: 1000, title: 'Essay', body: 'Essay in 0' };
    expect(scheduleId({ ...base, title: 'Essay v2' })).not.toBe(scheduleId(base));
    expect(scheduleId({ ...base, fireAt: 2000 })).not.toBe(scheduleId(base));
    expect(scheduleId({ ...base })).toBe(scheduleId(base));
  });
});

describe('asking for background work by itself (D-049)', () => {
  const base = { restricted: true, askedBefore: false, plannedReminders: 2, appLocked: false };
  it('asks once when reminders exist and battery saving applies', () => {
    expect(shouldAskBackgroundWork(base)).toBe(true);
  });
  it('never asks twice, without reminders, when allowed already or behind the lock screen', () => {
    expect(shouldAskBackgroundWork({ ...base, askedBefore: true })).toBe(false);
    expect(shouldAskBackgroundWork({ ...base, plannedReminders: 0 })).toBe(false);
    expect(shouldAskBackgroundWork({ ...base, restricted: false })).toBe(false);
    expect(shouldAskBackgroundWork({ ...base, appLocked: true })).toBe(false);
  });
});
