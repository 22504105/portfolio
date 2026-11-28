import NetInfo from '@react-native-community/netinfo';
import { randomUUID } from 'expo-crypto';
import { addDatabaseChangeListener, deleteDatabaseSync } from 'expo-sqlite';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/account/AuthProvider';
import { useDatabase } from '@/db/DatabaseProvider';
import { syncOutbox } from '@/db/schema';
import { dbFileName } from '@/db/types';
import { t } from '@/i18n';
import { supabaseRemote } from '@/services/remote';
import { isSupabaseConfigured, supabase } from '@/services/supabase';

import { syncAttachmentFiles } from './attachments';
import { backoffMs, pendingCount, syncOnce, type SyncContext } from './engine';
import { clearGuestImportPending, guestImportPending } from './guest';

/**
 * Runs sync for the signed-in account (SPEC §5.4) and exposes its status:
 * Saved · Syncing · Offline · Sync failed (+ Retry). Triggers: opening the file, app foreground,
 * network reconnect, local writes (debounced 3 s), manual retry. A failure retries with
 * exponential backoff. A guest has status `local` — nothing leaves the phone.
 */
export type SyncStatusValue = {
  status: 'local' | 'saved' | 'syncing' | 'offline' | 'failed';
  pending: number;
  lastError: string | null;
  lastSyncedAt: string | null;
  /** Number of completed sync cycles since the file was opened (the first pull gates "merge"). */
  cycles: number;
  retry: () => void;
};

const SyncContextReact = createContext<SyncStatusValue | null>(null);
const DEBOUNCE_MS = 3000;

export function SyncProvider({ children }: { children: ReactNode }) {
  const { db, owner, userId } = useDatabase();
  const { user } = useAuth();
  const active = isSupabaseConfigured && owner.kind === 'user' && user?.id === owner.userId;
  const [status, setStatus] = useState<SyncStatusValue['status']>(active ? 'saved' : 'local');
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pending, setPending] = useState(() => pendingCount(db));
  const [cycles, setCycles] = useState(0);
  const busy = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failures = useRef(0);
  const runRef = useRef<() => Promise<void>>(async () => {});

  const run = useCallback(async () => {
    if (!active) return;
    if (busy.current) {
      again.current = true;
      return;
    }
    const net = await NetInfo.fetch();
    if (net.isConnected === false) {
      setStatus('offline');
      return;
    }
    busy.current = true;
    setStatus('syncing');
    const client = supabase();
    const ctx: SyncContext = {
      db,
      remote: supabaseRemote(client),
      now: () => new Date().toISOString(),
      newId: randomUUID,
      conflictCopyTitle: (title) =>
        t('sync.conflictCopyTitle', { title: title || t('sync.untitled') }),
    };
    try {
      const result = await syncOnce(ctx);
      if (result.error) throw new Error(result.error);
      await syncAttachmentFiles(client, { db, userId, now: ctx.now, newId: randomUUID });
      failures.current = 0;
      setLastError(null);
      setLastSyncedAt(new Date().toISOString());
      setStatus('saved');
      setCycles((c) => c + 1);
      // Guest → account: the guest file goes only after the first successful full push (§5.3).
      if (guestImportPending(db) && pendingCount(db) === 0) {
        try {
          deleteDatabaseSync(dbFileName({ kind: 'guest' }));
        } catch {
          // Still open somewhere or already gone: try again after the next sync.
        }
        clearGuestImportPending(db);
      }
    } catch (error) {
      failures.current++;
      // Messages carry table names and status codes, never row contents.
      setLastError(error instanceof Error ? error.message : 'unknown');
      setStatus('failed');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void runRef.current(), backoffMs(failures.current));
    } finally {
      busy.current = false;
      setPending(pendingCount(db));
      if (again.current) {
        again.current = false;
        void runRef.current();
      }
    }
  }, [active, db, userId]);
  useEffect(() => {
    runRef.current = run;
  }, [run]);

  const schedule = useCallback(
    (delay = DEBOUNCE_MS) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(), delay);
    },
    [run],
  );

  useEffect(() => {
    if (!active) return;
    schedule(0); // first sync right after the file opens
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run();
    });
    let wasConnected = true;
    const net = NetInfo.addEventListener((s) => {
      const connected = s.isConnected !== false;
      if (!connected) setStatus('offline');
      if (connected && !wasConnected) void run();
      wasConnected = connected;
    });
    const outboxName = (syncOutbox as unknown as Record<symbol, string>)[
      Symbol.for('drizzle:Name')
    ];
    const changes = addDatabaseChangeListener((event) => {
      if (event.tableName === outboxName) {
        setPending(pendingCount(db));
        schedule();
      }
    });
    return () => {
      app.remove();
      net();
      changes.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [active, db, run, schedule]);

  const value = useMemo<SyncStatusValue>(
    () => ({
      status: active ? status : 'local',
      pending,
      lastError,
      lastSyncedAt,
      cycles,
      retry: () => {
        failures.current = 0;
        void run();
      },
    }),
    [active, status, pending, lastError, lastSyncedAt, cycles, run],
  );
  return <SyncContextReact.Provider value={value}>{children}</SyncContextReact.Provider>;
}

export function useSync(): SyncStatusValue {
  const value = useContext(SyncContextReact);
  if (!value) throw new Error('useSync must be used inside SyncProvider');
  return value;
}
