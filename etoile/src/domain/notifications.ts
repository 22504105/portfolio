import { addDays, weekday, type Day } from './dates';
import { fromWall, toWall } from './recurrence';

/**
 * Local notifications (SPEC §16), as pure planning: given what is in the database for the next days
 * and the user's settings, which reminders should be scheduled, at what instant, with what text.
 * The device side (`src/services/notifications.ts`) only diffs this plan against what is scheduled.
 */
export const NOTIFICATION_CATEGORIES = [
  'events',
  'tasks',
  'projects',
  'goals',
  'habits',
  'planning',
  'reflection',
  'weekly_review',
  'budget',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** Defaults: per-record reminders on; the daily routines off until the user turns them on. */
export const CATEGORY_DEFAULTS: Record<
  NotificationCategory,
  { enabled: boolean; time: string | null }
> = {
  events: { enabled: true, time: null },
  tasks: { enabled: true, time: null },
  projects: { enabled: true, time: '09:00' },
  goals: { enabled: true, time: '09:00' },
  habits: { enabled: true, time: null },
  planning: { enabled: false, time: '08:00' },
  reflection: { enabled: false, time: '21:00' },
  weekly_review: { enabled: false, time: '19:00' },
  budget: { enabled: true, time: null },
};

/** Offsets offered in the forms, minutes before the start (0 = at start). */
export const REMINDER_OFFSETS = [0, 5, 10, 15, 30, 60, 120, 1440] as const;

export type CategorySetting = { enabled: boolean; time: string | null };
export type Settings = Record<NotificationCategory, CategorySetting>;

export type PlannedNotification = {
  /** Stable identity: the same reminder planned twice has the same key (idempotent scheduling). */
  key: string;
  category: NotificationCategory;
  fireAt: number;
  title: string;
  body: string;
  /** Route opened when the notification is tapped. */
  route: string;
};

export type Labels = {
  eventStarts: (title: string, minutes: number) => string;
  taskStarts: (title: string, minutes: number) => string;
  projectDeadline: (title: string) => string;
  goalDeadline: (title: string) => string;
  habit: (name: string) => string;
  planningTitle: string;
  planningBody: string;
  reflectionTitle: string;
  reflectionBody: string;
  weeklyTitle: string;
  weeklyBody: string;
  appName: string;
  genericBody: string;
};

export type PlanInput = {
  now: number;
  timeZone: string;
  /** Days ahead to plan (inclusive of today). */
  horizonDays: number;
  weekStart: number;
  settings: Settings;
  quietHours: { start: string; end: string } | null;
  privacy: boolean;
  labels: Labels;
  events: { id: string; title: string; startMs: number; offsets: number[] }[];
  tasks: { id: string; title: string; startMs: number; offsets: number[] }[];
  deadlines: { kind: 'project' | 'goal'; id: string; title: string; date: Day }[];
  /** Habits with a reminder time and the days (in the horizon) on which they are still due. */
  habits: { id: string; name: string; time: string; dueDays: Day[] }[];
  /** Days that already have an evening reflection (no reminder then). */
  reflectedDays: Day[];
  /** Upper bound kept below Android's per-app alarm limit (about 500). */
  max?: number;
};

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

function at(day: Day, hhmm: string, timeZone: string): number {
  const [hour, minute] = hhmm.split(':').map(Number);
  return fromWall({ day, hour, minute }, timeZone);
}

/**
 * Quiet hours (SPEC §16): a reminder that falls inside them moves to their end. Handles windows
 * that cross midnight (22:00–07:00) and empty windows (start = end → no quiet hours).
 */
export function applyQuietHours(
  fireAt: number,
  quiet: { start: string; end: string } | null,
  timeZone: string,
): number {
  if (!quiet || quiet.start === quiet.end) return fireAt;
  const wall = toWall(fireAt, timeZone);
  const minute = wall.hour * 60 + wall.minute;
  const start = toMinutes(quiet.start);
  const end = toMinutes(quiet.end);
  const overnight = start > end;
  const inside = overnight ? minute >= start || minute < end : minute >= start && minute < end;
  if (!inside) return fireAt;
  // Overnight window entered in the evening ends tomorrow morning.
  const endDay = overnight && minute >= start ? addDays(wall.day, 1) : wall.day;
  return at(endDay, quiet.end, timeZone);
}

export function planNotifications(input: PlanInput): PlannedNotification[] {
  const { now, timeZone, settings, labels } = input;
  const today = toWall(now, timeZone).day;
  const until = now + input.horizonDays * 86_400_000;
  const out: PlannedNotification[] = [];
  const push = (n: Omit<PlannedNotification, 'fireAt'> & { fireAt: number }) => {
    const fireAt = applyQuietHours(n.fireAt, input.quietHours, timeZone);
    if (fireAt <= now || fireAt > until) return;
    out.push({ ...n, fireAt });
  };
  const on = (c: NotificationCategory) => settings[c]?.enabled ?? CATEGORY_DEFAULTS[c].enabled;
  const time = (c: NotificationCategory) =>
    settings[c]?.time ?? CATEGORY_DEFAULTS[c].time ?? '09:00';

  if (on('events')) {
    for (const e of input.events) {
      for (const offset of new Set(e.offsets)) {
        push({
          key: `events:${e.id}:${e.startMs}:${offset}`,
          category: 'events',
          fireAt: e.startMs - offset * 60_000,
          title: e.title,
          body: labels.eventStarts(e.title, offset),
          route: '/calendar',
        });
      }
    }
  }
  if (on('tasks')) {
    for (const task of input.tasks) {
      for (const offset of new Set(task.offsets)) {
        push({
          key: `tasks:${task.id}:${task.startMs}:${offset}`,
          category: 'tasks',
          fireAt: task.startMs - offset * 60_000,
          title: task.title,
          body: labels.taskStarts(task.title, offset),
          route: `/task/${task.id}`,
        });
      }
    }
  }
  for (const d of input.deadlines) {
    const category = d.kind === 'project' ? 'projects' : 'goals';
    if (!on(category)) continue;
    push({
      key: `${category}:${d.id}:${d.date}`,
      category,
      fireAt: at(d.date, time(category), timeZone),
      title: d.title,
      body: d.kind === 'project' ? labels.projectDeadline(d.title) : labels.goalDeadline(d.title),
      route: d.kind === 'project' ? `/project/${d.id}` : `/goal/${d.id}`,
    });
  }
  if (on('habits')) {
    for (const h of input.habits) {
      for (const day of h.dueDays) {
        push({
          key: `habits:${h.id}:${day}`,
          category: 'habits',
          fireAt: at(day, h.time, timeZone),
          title: h.name,
          body: labels.habit(h.name),
          route: '/',
        });
      }
    }
  }
  const reflected = new Set(input.reflectedDays);
  for (let i = 0; i < input.horizonDays; i++) {
    const day = addDays(today, i);
    if (on('planning')) {
      push({
        key: `planning:${day}`,
        category: 'planning',
        fireAt: at(day, time('planning'), timeZone),
        title: labels.planningTitle,
        body: labels.planningBody,
        route: '/',
      });
    }
    if (on('reflection') && !reflected.has(day)) {
      push({
        key: `reflection:${day}`,
        category: 'reflection',
        fireAt: at(day, time('reflection'), timeZone),
        title: labels.reflectionTitle,
        body: labels.reflectionBody,
        route: `/reflection/${day}`,
      });
    }
    // Weekly review on the last day of the user's week.
    if (on('weekly_review') && weekday(day) === (input.weekStart + 6) % 7) {
      push({
        key: `weekly_review:${day}`,
        category: 'weekly_review',
        fireAt: at(day, time('weekly_review'), timeZone),
        title: labels.weeklyTitle,
        body: labels.weeklyBody,
        route: '/progress',
      });
    }
  }
  return out.sort((a, b) => a.fireAt - b.fireAt).slice(0, input.max ?? 60);
}

/**
 * Budget alerts (SPEC §14.3, §16): one notification when a budget first reaches 80 % and one at
 * 100 % in a month. `sent` holds keys already notified; returns the new alerts (fire now).
 */
export function budgetAlerts(
  budgets: { id: string; name: string; ratio: number }[],
  month: string,
  sent: ReadonlySet<string>,
  labels: { near: (name: string) => string; over: (name: string) => string; title: string },
  privacy: { on: boolean; genericBody: string },
): { key: string; title: string; body: string }[] {
  const out: { key: string; title: string; body: string }[] = [];
  for (const b of budgets) {
    const level = b.ratio >= 1 ? 100 : b.ratio >= 0.8 ? 80 : 0;
    if (!level) continue;
    const key = `budget:${b.id}:${month}:${level}`;
    if (sent.has(key)) continue;
    out.push({
      key,
      title: labels.title,
      body: privacy.on
        ? privacy.genericBody
        : level === 100
          ? labels.over(b.name)
          : labels.near(b.name),
    });
  }
  return out;
}

/** 32-bit FNV-1a, hex — enough to notice that a reminder's text changed. */
function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

/**
 * Identifier of a scheduled notification: the reminder's key plus its instant and a hash of its
 * text, so a moved time (quiet hours, edited start) or a renamed record replaces the old one.
 */
export function scheduleId(
  n: Pick<PlannedNotification, 'key' | 'fireAt' | 'title' | 'body'>,
): string {
  return `${n.key}@${n.fireAt}#${fnv(`${n.title}|${n.body}`)}`;
}

/** What to cancel and what to schedule so the device matches the plan. */
export function diffSchedule(
  planned: readonly PlannedNotification[],
  scheduled: readonly { notificationId: string }[],
): { cancel: string[]; schedule: PlannedNotification[] } {
  const byId = new Map(planned.map((p) => [scheduleId(p), p]));
  const have = new Set(scheduled.map((s) => s.notificationId));
  return {
    cancel: [...have].filter((id) => !byId.has(id)),
    schedule: [...byId.entries()].filter(([id]) => !have.has(id)).map(([, p]) => p),
  };
}

/**
 * Whether to open the system "allow background work" prompt by itself (D-049): once per device,
 * only when there is something to remind about, battery optimisation applies, and the app is not
 * behind its own lock screen (the fingerprint prompt comes first).
 */
export function shouldAskBackgroundWork(input: {
  restricted: boolean;
  askedBefore: boolean;
  plannedReminders: number;
  appLocked: boolean;
}): boolean {
  return input.restricted && !input.askedBefore && input.plannedReminders > 0 && !input.appLocked;
}
