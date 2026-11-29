import type { Preferences, Repositories } from '@/db/repositories';
import { addDays, type Day } from '@/domain/dates';
import { budgetStatus, monthRange } from '@/domain/finance';
import { isDue } from '@/domain/habits';
import type { Labels, PlanInput } from '@/domain/notifications';
import { expandEvent, toWall } from '@/domain/recurrence';

/**
 * Reads what the notification plan needs from the repositories (SPEC §16): event occurrences and
 * timed tasks in the horizon with their reminder offsets, project and goal deadlines, habits with a
 * reminder time on the days they are still due, and days that already have a reflection.
 * Pure over the database — tested on SQLite; the device scheduling lives in `notifications.ts`.
 */
export function gatherPlanInput(
  repos: Repositories,
  prefs: Pick<
    Preferences,
    'weekStart' | 'quietHoursStart' | 'quietHoursEnd' | 'notificationPrivacy'
  >,
  now: number,
  timeZone: string,
  labels: Labels,
  horizonDays = 7,
): PlanInput {
  const today = toWall(now, timeZone).day;
  const last: Day = addDays(today, horizonDays);
  const fromIso = new Date(now).toISOString();
  const toIso = new Date(now + (horizonDays + 1) * 86_400_000).toISOString();

  const eventRows = repos.events.listForRange(fromIso, toIso);
  const exceptions = repos.events.listExceptions(eventRows.map((e) => e.id));
  const eventOffsets = repos.reminders.byEntity(
    'event',
    eventRows.map((e) => e.id),
  );
  const events = eventRows.flatMap((e) => {
    const offsets = eventOffsets.get(e.id);
    if (!offsets?.length || e.allDay) return [];
    return expandEvent(
      e,
      exceptions.filter((x) => x.eventId === e.id),
      fromIso,
      toIso,
    ).map((o) => ({ id: e.id, title: o.title, startMs: Date.parse(o.startAt), offsets }));
  });

  const taskRows = repos.tasks
    .listBetween(today, last)
    .filter((t) => t.startAt && t.status !== 'completed' && t.status !== 'cancelled');
  const taskOffsets = repos.reminders.byEntity(
    'task',
    taskRows.map((t) => t.id),
  );
  const tasks = taskRows.flatMap((t) => {
    const offsets = taskOffsets.get(t.id);
    return offsets?.length
      ? [{ id: t.id, title: t.title, startMs: Date.parse(t.startAt!), offsets }]
      : [];
  });

  const deadlines = repos.deadlines
    .listBetween(today, last)
    .map((d) => ({ kind: d.kind, id: d.id, title: d.title, date: d.date }));

  const habits = repos.habits
    .listActive()
    .filter((h) => h.reminderTime)
    .map((h) => {
      const logs = repos.habitLogs.listForHabit(h.id, today, last);
      const pauses = repos.habitPauses.list(h.id);
      const dueDays: Day[] = [];
      for (let i = 0; i < horizonDays; i++) {
        const day = addDays(today, i);
        const doneThatDay = logs.some((l) => l.logDate === day && l.quantity > 0);
        if (!doneThatDay && isDue(h, day, logs, pauses, prefs.weekStart)) dueDays.push(day);
      }
      return { id: h.id, name: h.name, time: h.reminderTime!, dueDays };
    });

  const reflectedDays = repos.reflections
    .listRecent(14)
    .map((r) => r.date)
    .filter((d) => d >= today);

  return {
    now,
    timeZone,
    horizonDays,
    weekStart: prefs.weekStart,
    settings: repos.notificationSettings.all(),
    quietHours:
      prefs.quietHoursStart && prefs.quietHoursEnd
        ? { start: prefs.quietHoursStart, end: prefs.quietHoursEnd }
        : null,
    privacy: prefs.notificationPrivacy,
    labels,
    events,
    tasks,
    deadlines,
    habits,
    reflectedDays,
  };
}

/** This month's budgets with how much of each is used (for budget alerts). */
export function budgetRatios(
  repos: Repositories,
  today: Day,
  overallName: string,
): { id: string; name: string; ratio: number }[] {
  const range = monthRange(today);
  const rows = repos.transactions.list({ ...range, kind: 'expense' }, 5000);
  const categories = new Map(repos.categories.list('expense').map((c) => [c.id, c.name]));
  return repos.budgets.listFor(today.slice(0, 7)).map((b) => ({
    id: b.id,
    name: b.categoryId ? (categories.get(b.categoryId) ?? overallName) : overallName,
    ratio: budgetStatus(b, rows, today).ratio,
  }));
}
