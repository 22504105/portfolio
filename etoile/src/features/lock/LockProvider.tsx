import * as LocalAuthentication from 'expo-local-authentication';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { usePreferences } from '@/db/hooks';
import { useDatabase } from '@/db/DatabaseProvider';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

import { promptOnce, relockClock, useLockSession, type LockSection } from './lockSession';

/**
 * App lock and journal / finance locks (SPEC §17) with biometrics or the device PIN
 * (expo-local-authentication). Unlocking lasts until the app has been in the background for the
 * re-lock time. Explained to the user as access protection, not encryption.
 */
type Section = LockSection;
type LockValue = {
  isLocked: (section: Section) => boolean;
  unlock: (section: Section) => Promise<boolean>;
  /** Whether the device can authenticate at all (enrolled biometrics or a screen lock). */
  available: () => Promise<boolean>;
  /** Confirms the user's identity (used before turning a lock on or off). */
  authenticate: () => Promise<boolean>;
};

const LockContext = createContext<LockValue | null>(null);

async function authenticate(): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: t('lock.prompt'),
      cancelLabel: t('common.cancel'),
      disableDeviceFallback: false,
    });
    return r.success;
  } catch {
    return false;
  }
}

async function available(): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

export function LockProvider({ children }: { children: ReactNode }) {
  const prefs = usePreferences();
  const { owner } = useDatabase();
  const ownerKey = owner.kind === 'user' ? owner.userId : 'guest';
  const unlocked = useLockSession((s) => s.unlocked);
  const setOwner = useLockSession((s) => s.setOwner);
  const markUnlocked = useLockSession((s) => s.markUnlocked);
  const relockAll = useLockSession((s) => s.relockAll);
  const timeout = prefs?.lockTimeout ?? 60;

  // Another account / the guest file: its own lock state.
  useEffect(() => setOwner(ownerKey), [ownerKey, setOwner]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') relockClock.onBackground(Date.now());
      if (state === 'active' && relockClock.onActive(Date.now(), timeout)) relockAll();
    });
    return () => sub.remove();
  }, [timeout, relockAll]);

  const authenticateTracked = useCallback(() => promptOnce(authenticate), []);

  const enabled = useCallback(
    (section: LockSection) =>
      section === 'app'
        ? !!prefs?.appLock
        : section === 'journal'
          ? !!prefs?.journalLock
          : !!prefs?.financeLock,
    [prefs],
  );

  const unlock = useCallback(
    async (section: LockSection) => {
      const ok = await authenticateTracked();
      if (ok) markUnlocked(section);
      return ok;
    },
    [authenticateTracked, markUnlocked],
  );

  const value = useMemo<LockValue>(
    () => ({
      isLocked: (section) => enabled(section) && !unlocked[section],
      unlock,
      available,
      authenticate: authenticateTracked,
    }),
    [enabled, unlocked, unlock, authenticateTracked],
  );

  const appLocked = !!prefs?.appLock && !unlocked.app;
  return (
    <LockContext.Provider value={value}>
      {children}
      {appLocked ? <AppLockScreen onUnlock={() => unlock('app')} /> : null}
    </LockContext.Provider>
  );
}

export function useLock(): LockValue {
  const v = useContext(LockContext);
  if (!v) throw new Error('useLock must be used inside LockProvider');
  return v;
}

/** Full-screen cover while the app is locked; asks for authentication right away. */
function AppLockScreen({ onUnlock }: { onUnlock: () => Promise<boolean> }) {
  const styles = useStyles();
  // The automatic prompt runs once per locked period, even if this screen is remounted.
  useEffect(() => {
    const session = useLockSession.getState();
    if (session.autoPrompted) return;
    session.setAutoPrompted(true);
    void onUnlock();
  }, [onUnlock]);
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.cover]}
      accessibilityViewIsModal
      testID="app-lock">
      <Text variant="display" align="center" accessibilityRole="header">
        ÉTOILE ✦
      </Text>
      <Text variant="body" color="textSecondary" align="center">
        {t('lock.appLocked')}
      </Text>
      <Button
        label={t('lock.unlock')}
        onPress={() => void onUnlock()}
        style={styles.centered}
        testID="app-unlock"
      />
    </View>
  );
}

/** Shows `children` unless the journal / finance lock is on and not yet unlocked. */
export function SectionGate({
  section,
  children,
}: {
  section: 'journal' | 'finance';
  children: ReactNode;
}) {
  const lock = useLock();
  return lock.isLocked(section) ? <LockedSection section={section} /> : <>{children}</>;
}

/** Placeholder for a locked journal or finance area, with an Unlock button. */
export function LockedSection({ section }: { section: 'journal' | 'finance' }) {
  const styles = useStyles();
  const lock = useLock();
  return (
    <View style={styles.section} testID={`locked-${section}`}>
      <Text variant="title" align="center">
        {t(section === 'journal' ? 'lock.journalLocked' : 'lock.financeLocked')}
      </Text>
      <Text variant="label" color="textSecondary" align="center">
        {t('lock.notEncryption')}
      </Text>
      <Button
        label={t('lock.unlock')}
        variant="secondary"
        onPress={() => void lock.unlock(section)}
        style={styles.centered}
        testID={`unlock-${section}`}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cover: {
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.spacing.lg,
    padding: t.spacing.xl,
    zIndex: 1000,
    elevation: 1000,
  },
  section: { alignItems: 'center', gap: t.spacing.sm, paddingVertical: t.spacing.xl },
  centered: { alignSelf: 'center' },
}));
