import { randomUUID } from 'expo-crypto';
import * as SplashScreen from 'expo-splash-screen';
import { deleteDatabaseSync } from 'expo-sqlite';
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { ErrorState } from '@/components/ui';
import { t } from '@/i18n';

import { openAppDatabase, type OpenedDatabase } from './client';
import { createRepositories, type Repositories } from './repositories';
import { dbFileName, ownerUserId, type AppDb, type DbOwner } from './types';

type DatabaseContextValue = {
  db: AppDb;
  repos: Repositories;
  owner: DbOwner;
  userId: string;
  /** Close the current file and open another owner's (account switch, demo data). */
  switchOwner: (owner: DbOwner) => void;
};

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

const filesToRemove = new Set<string>();

/** Deletes this owner's file from the device as soon as it is closed (SPEC §5.2, §9.2). */
export function removeFileWhenClosed(owner: DbOwner): void {
  filesToRemove.add(dbFileName(owner));
}

// Development builds only; the require is removed from the release bundle (SPEC §19.4).
const demoMode: typeof import('./demo/mode') | null =
  __DEV__ || process.env.EXPO_PUBLIC_APP_ENV === 'development'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./demo/mode')
    : null;

type OpenState = { owner: DbOwner; opened: OpenedDatabase } | { owner: DbOwner; error: unknown };

function open(owner: DbOwner): OpenState {
  try {
    return { owner, opened: openAppDatabase(owner) };
  } catch (error) {
    // Never log row contents; the error itself carries no user data.
    console.error('[db] failed to open database', error);
    return { owner, error };
  }
}

/**
 * Opens the account's (or the guest) database (SPEC §5.2) and provides repositories. Switching owner remounts
 * everything below (keyed by file name), so live queries re-subscribe to the new file and no data
 * from the previous user can stay on screen.
 */
export function DatabaseProvider({
  owner: accountOwner = { kind: 'guest' },
  children,
}: {
  /**
   * The signed-in account's file, or the guest file (SPEC §5.2). The parent keys this provider by
   * the owner, so signing in or out remounts everything and nothing of the previous owner stays.
   */
  owner?: DbOwner;
  children: ReactNode;
}) {
  const [state, setState] = useState<OpenState>(() =>
    open(demoMode?.startInDemo() ? { kind: 'demo' } : accountOwner),
  );

  const switchOwner = useCallback((owner: DbOwner) => setState(open(owner)), []);

  // Closes the previous file whenever the owner changes, and the current one on unmount; a file
  // marked for removal ("Remove data from this device", account deletion) is deleted once closed.
  useEffect(
    () => () => {
      if (!('opened' in state)) return;
      state.opened.close();
      if (filesToRemove.delete(state.opened.fileName)) {
        try {
          deleteDatabaseSync(state.opened.fileName);
        } catch (error) {
          console.error('[db] could not remove the database file', error);
        }
      }
    },
    [state],
  );

  const value = useMemo<DatabaseContextValue | null>(() => {
    if (!('opened' in state)) return null;
    const userId = ownerUserId(state.owner);
    const repos = createRepositories({
      db: state.opened.db,
      userId,
      now: () => new Date().toISOString(),
      newId: randomUUID,
    });
    return { db: state.opened.db, repos, owner: state.owner, userId, switchOwner };
  }, [state, switchOwner]);

  useEffect(() => {
    if (!value) SplashScreen.hideAsync().catch(() => {});
  }, [value]);

  if (!value) {
    return (
      <ErrorState
        title={t('database.errorTitle')}
        body={t('database.errorBody')}
        testID="database-error"
      />
    );
  }

  return (
    <DatabaseContext.Provider value={value}>
      <Fragment key={'opened' in state ? state.opened.fileName : 'none'}>{children}</Fragment>
    </DatabaseContext.Provider>
  );
}

export function useDatabase(): DatabaseContextValue {
  const value = useContext(DatabaseContext);
  if (!value) throw new Error('useDatabase must be used inside DatabaseProvider');
  return value;
}

/** Repositories for the current user — the only way UI code writes data. */
export function useRepositories(): Repositories {
  return useDatabase().repos;
}
