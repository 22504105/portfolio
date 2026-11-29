import * as Battery from 'expo-battery';
import Constants from 'expo-constants';
import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useState } from 'react';
import { eq } from 'drizzle-orm';
import { AppState, Linking, Platform } from 'react-native';

import { appMeta } from '@/db/schema';
import type { AppDb } from '@/db/types';
import { shouldAskBackgroundWork } from '@/domain/notifications';

/**
 * Battery optimisation and reminders (SPEC §16, D-045). Samsung's One UI freezes background apps
 * that are battery-optimised; an alarm due while the app is frozen is deferred until it is opened
 * again, and by then the reminder is stale. Leaving optimisation on is the user's choice — the app
 * only says so and opens the system prompt.
 */

/** True when Android battery optimisation applies to ÉTOILE (always false off Android). */
export async function batteryRestricted(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    return await Battery.isBatteryOptimizationEnabledAsync();
  } catch {
    return false;
  }
}

/**
 * Opens the system "Let the app always run in the background?" prompt for ÉTOILE; falls back to
 * the battery optimisation list, then to the app's settings page.
 */
export async function requestUnrestricted(): Promise<void> {
  const pkg = Constants.expoConfig?.android?.package;
  try {
    if (!pkg) throw new Error('no package');
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
      { data: `package:${pkg}` },
    );
    return;
  } catch {
    // Some vendors block the direct prompt.
  }
  try {
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS,
    );
  } catch {
    await Linking.openSettings();
  }
}

/** Live flag, re-checked whenever the app comes back to the foreground (after the prompt too). */
export function useBatteryRestricted(): boolean {
  const [restricted, setRestricted] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () =>
      void batteryRestricted().then((r) => {
        if (alive) setRestricted(r);
      });
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return restricted;
}

const ASKED_KEY = 'background_work_asked';

/** Whether ÉTOILE already opened the background-work prompt by itself on this device. */
export function backgroundWorkAsked(db: AppDb): boolean {
  return !!db.select().from(appMeta).where(eq(appMeta.key, ASKED_KEY)).get();
}

/**
 * Opens the system "allow background work" prompt by itself once per device (D-049) — when there
 * are reminders to deliver and the app is not behind its own lock screen. Android lets only the
 * user grant it; the app cannot switch it on silently.
 */
export async function askBackgroundWorkOnce(
  db: AppDb,
  plannedReminders: number,
  appLocked: boolean,
): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const askedBefore = backgroundWorkAsked(db);
  if (askedBefore || plannedReminders === 0 || appLocked) return false;
  const restricted = await batteryRestricted();
  if (!shouldAskBackgroundWork({ restricted, askedBefore, plannedReminders, appLocked })) {
    return false;
  }
  db.insert(appMeta)
    .values({ key: ASKED_KEY, value: new Date().toISOString() })
    .onConflictDoUpdate({ target: appMeta.key, set: { value: new Date().toISOString() } })
    .run();
  await requestUnrestricted();
  return true;
}
