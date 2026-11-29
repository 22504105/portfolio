import { eq } from 'drizzle-orm';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { Preferences, Repositories } from '@/db/repositories';
import { appMeta, scheduledNotifications } from '@/db/schema';
import type { AppDb } from '@/db/types';
import {
  budgetAlerts,
  diffSchedule,
  NOTIFICATION_CATEGORIES,
  planNotifications,
  scheduleId,
  type Labels,
  type NotificationCategory,
} from '@/domain/notifications';
import { toWall } from '@/domain/recurrence';
import { t } from '@/i18n';

import { budgetRatios, gatherPlanInput } from './notificationPlan';

/**
 * Device side of local notifications (SPEC §16). Nothing server-side: the plan is computed from
 * the database and reconciled with what is scheduled (local `scheduled_notifications`). Delivery is
 * best effort — Android may delay or drop alarms (battery optimisation); the app never promises.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const BUDGET_SENT_KEY = 'budget_alerts_sent';

/** One Android channel per category, so the user can also control them in system settings. */
export async function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  for (const c of NOTIFICATION_CATEGORIES) {
    await Notifications.setNotificationChannelAsync(c, {
      name: t(`notifications.categories.${c}` as 'notifications.categories.events'),
      importance:
        c === 'events' || c === 'tasks' ? AndroidImportance.HIGH : AndroidImportance.DEFAULT,
    });
  }
}

export async function permissionGranted(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted;
}

/** Asks for permission (Android 13+ POST_NOTIFICATIONS); call only when the user sets a reminder. */
export async function requestPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

export function notificationLabels(): Labels {
  const minutes = (m: number) =>
    m === 0 ? t('notifications.now') : t('notifications.inMinutes', { count: m });
  return {
    eventStarts: (title, m) => t('notifications.eventStarts', { title, when: minutes(m) }),
    taskStarts: (title, m) => t('notifications.taskStarts', { title, when: minutes(m) }),
    projectDeadline: (title) => t('notifications.projectDeadline', { title }),
    goalDeadline: (title) => t('notifications.goalDeadline', { title }),
    habit: (name) => t('notifications.habit', { name }),
    planningTitle: t('notifications.planningTitle'),
    planningBody: t('notifications.planningBody'),
    reflectionTitle: t('notifications.reflectionTitle'),
    reflectionBody: t('notifications.reflectionBody'),
    weeklyTitle: t('notifications.weeklyTitle'),
    weeklyBody: t('notifications.weeklyBody'),
    appName: 'ÉTOILE',
    genericBody: t('notifications.generic'),
  };
}

/**
 * Makes the scheduled notifications match the plan: cancels what is no longer wanted, schedules
 * what is missing, records both in `scheduled_notifications`. Runs on start (reconciliation) and
 * after every change (debounced by the caller). Without permission, everything is cancelled.
 */
export async function reconcileNotifications(
  db: AppDb,
  repos: Repositories,
  prefs: Preferences,
  timeZone: string,
): Promise<{ scheduled: number; cancelled: number; planned: number }> {
  const scheduled = db.select().from(scheduledNotifications).all();
  const granted = await permissionGranted();
  const plan = granted
    ? planNotifications(gatherPlanInput(repos, prefs, Date.now(), timeZone, notificationLabels()))
    : [];
  const { cancel, schedule } = diffSchedule(plan, scheduled);

  for (const id of cancel) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    db.delete(scheduledNotifications).where(eq(scheduledNotifications.notificationId, id)).run();
  }
  for (const n of schedule) {
    const id = scheduleId(n);
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title: n.title, body: n.body, data: { route: n.route } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(n.fireAt),
          channelId: n.category,
        },
      });
      db.insert(scheduledNotifications)
        .values({
          entityType: n.category,
          entityId: n.key,
          notificationId: id,
          fireAt: new Date(n.fireAt).toISOString(),
        })
        .onConflictDoNothing()
        .run();
    } catch (error) {
      // One failed alarm must not stop the rest; it is retried on the next reconciliation.
      console.warn('[notifications] schedule failed', error instanceof Error ? error.message : '');
    }
  }
  if (granted) await sendBudgetAlerts(db, repos, prefs, timeZone);
  return { scheduled: schedule.length, cancelled: cancel.length, planned: plan.length };
}

/** Budget alerts at 80 % and 100 %, once per budget and month (SPEC §14.3). */
async function sendBudgetAlerts(
  db: AppDb,
  repos: Repositories,
  prefs: Preferences,
  timeZone: string,
) {
  if (!repos.notificationSettings.all().budget.enabled) return;
  const today = toWall(Date.now(), timeZone).day;
  const row = db.select().from(appMeta).where(eq(appMeta.key, BUDGET_SENT_KEY)).get();
  const sent = new Set<string>(row ? (JSON.parse(row.value) as string[]) : []);
  const alerts = budgetAlerts(
    budgetRatios(repos, today, t('finance.overallBudget')),
    today.slice(0, 7),
    sent,
    {
      title: t('notifications.budgetTitle'),
      near: (name) => t('notifications.budgetNear', { name }),
      over: (name) => t('notifications.budgetOver', { name }),
    },
    { on: prefs.notificationPrivacy, genericBody: t('notifications.generic') },
  );
  for (const a of alerts) {
    await Notifications.scheduleNotificationAsync({
      content: { title: a.title, body: a.body, data: { route: '/finance/budgets' } },
      trigger: { channelId: 'budget' } as Notifications.NotificationTriggerInput,
    }).catch(() => {});
    sent.add(a.key);
  }
  if (alerts.length) {
    // Keep only this month's keys.
    const keep = [...sent].filter((k) => k.includes(`:${today.slice(0, 7)}:`));
    db.insert(appMeta)
      .values({ key: BUDGET_SENT_KEY, value: JSON.stringify(keep) })
      .onConflictDoUpdate({ target: appMeta.key, set: { value: JSON.stringify(keep) } })
      .run();
  }
}

export type { NotificationCategory };
