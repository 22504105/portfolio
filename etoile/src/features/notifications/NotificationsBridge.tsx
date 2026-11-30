import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { deviceTimeZone } from '@/config/timezone';
import { useDatabase } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import { i18n } from '@/i18n';
import { useLockSession } from '@/features/lock/lockSession';
import { askBackgroundWorkOnce } from '@/services/battery';
import { ensureChannels, reconcileNotifications } from '@/services/notifications';

/** Tables whose changes never affect reminders (avoid rescheduling on sync bookkeeping). */
const IGNORED = new Set([
  'sync_outbox',
  'sync_state',
  'sync_conflicts',
  'scheduled_notifications',
  'app_meta',
]);

/**
 * Keeps local notifications in step with the data (SPEC §16): reconciles on start, on app
 * foreground and after any change (debounced 2 s); opens the related screen when a notification is
 * tapped.
 */
export function NotificationsBridge() {
  const { db, repos, owner } = useDatabase();
  // Demo records must never ring on the phone.
  const demo = owner.kind === 'demo';
  const prefs = usePreferences();
  const prefsRef = useRef(prefs);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      const p = prefsRef.current;
      if (demo || !p || running.current || !alive) return;
      running.current = true;
      try {
        const r = await reconcileNotifications(db, repos, p, deviceTimeZone());
        // Once per device: open the system "allow background work" prompt (D-049), after the
        // fingerprint prompt if the app is locked.
        const appLocked = !!p.appLock && !useLockSession.getState().unlocked.app;
        await askBackgroundWorkOnce(db, r.planned, appLocked);
      } catch (error) {
        console.warn(
          '[notifications] reconcile failed',
          error instanceof Error ? error.message : '',
        );
      } finally {
        running.current = false;
      }
    };
    const schedule = (delay = 2000) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(), delay);
    };
    ensureChannels().catch(() => {});
    schedule(500);
    const app = AppState.addEventListener('change', (s) => s === 'active' && schedule(300));
    const changes = addDatabaseChangeListener((e) => {
      if (!IGNORED.has(e.tableName)) schedule();
    });
    // Unlocking the app may be the moment the background-work prompt was waiting for.
    const unlockSub = useLockSession.subscribe((state, prev) => {
      if (state.unlocked.app && !prev.unlocked.app) schedule(800);
    });
    const tap = Notifications.addNotificationResponseReceivedListener((response) => {
      const route = response.notification.request.content.data?.route;
      if (typeof route === 'string' && route.startsWith('/')) router.push(route as never);
    });
    return () => {
      alive = false;
      app.remove();
      changes.remove();
      unlockSub();
      tap.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [db, repos, demo]);

  // Channel names are localized. This bridge sits outside PreferencesBridge (no remount on a
  // language change), and at start-up the stored language arrives while channels are still being
  // created — so rename them whenever the language changes.
  useEffect(() => {
    const rename = () => void ensureChannels().catch(() => {});
    i18n.on('languageChanged', rename);
    return () => i18n.off('languageChanged', rename);
  }, []);

  // Preferences (quiet hours, privacy) also change the plan.
  useEffect(() => {
    if (demo || !prefs) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      reconcileNotifications(db, repos, prefs, deviceTimeZone()).catch(() => {});
    }, 1000);
  }, [prefs, db, repos, demo]);

  return null;
}
