import { eq } from 'drizzle-orm';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';

import { PENDING_SIGNUP_KEY } from '@/account/AuthProvider';
import { Dialog, useToast } from '@/components/ui';
import { openAppDatabase } from '@/db/client';
import { useDatabase, useRepositories } from '@/db/DatabaseProvider';
import { appMeta } from '@/db/schema';
import { t } from '@/i18n';

import { adoptGuestName, hasGuestData, importGuestData } from './guest';
import { useSync } from './SyncProvider';

const DECISION_KEY = 'guest_decision';

/**
 * Guest data on first sign-in (SPEC §5.3):
 * - right after signing up on this device → the guest data is copied into the new account;
 * - logging into an existing account while guest data exists → the user chooses "Merge" or
 *   "Keep separate" (never silent). Merge waits for the first pull so the account's own rows
 *   (preferences, categories) are known and win over the guest's.
 * The decision is stored in the account file, so the question is asked once.
 */
export function GuestDataBridge() {
  const { db, owner, userId } = useDatabase();
  const repos = useRepositories();
  const sync = useSync();
  const toast = useToast();
  const [ask, setAsk] = useState(false);

  const decided = () => !!db.select().from(appMeta).where(eq(appMeta.key, DECISION_KEY)).get();
  const decide = (value: string) =>
    db
      .insert(appMeta)
      .values({ key: DECISION_KEY, value })
      .onConflictDoUpdate({ target: appMeta.key, set: { value } })
      .run();

  const runImport = (mode: 'copy' | 'merge') => {
    const guest = openAppDatabase({ kind: 'guest' });
    try {
      if (hasGuestData(guest.db)) {
        importGuestData(guest.db, db, userId, mode, () => new Date().toISOString());
        toast({ message: t(mode === 'copy' ? 'account.guestCopied' : 'account.guestMerged') });
      }
      // The name typed during onboarding fills an account that has none yet.
      adoptGuestName(guest.db, repos);
    } finally {
      guest.close();
    }
    decide(mode);
  };

  useEffect(() => {
    if (owner.kind !== 'user' || decided()) return;
    let cancelled = false;
    (async () => {
      const pending = await SecureStore.getItemAsync(PENDING_SIGNUP_KEY).catch(() => null);
      if (cancelled) return;
      if (pending === userId) {
        await SecureStore.deleteItemAsync(PENDING_SIGNUP_KEY).catch(() => {});
        runImport('copy');
        sync.retry();
        return;
      }
      // Existing account: ask only after the first successful pull of this file.
      if (sync.cycles === 0) return;
      const guest = openAppDatabase({ kind: 'guest' });
      let has = false;
      try {
        has = hasGuestData(guest.db);
        // Nothing else to merge: still keep the name from onboarding if the account has none.
        if (!has) adoptGuestName(guest.db, repos);
      } finally {
        guest.close();
      }
      if (has) setAsk(true);
      else decide('none');
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-checked when the first sync completes
  }, [owner.kind, userId, sync.cycles]);

  return (
    <Dialog
      open={ask}
      title={t('account.guestTitle')}
      message={t('account.guestBody')}
      onClose={() => {
        setAsk(false);
        decide('separate');
      }}
      primaryAction={{
        label: t('account.guestMerge'),
        onPress: () => {
          setAsk(false);
          runImport('merge');
          sync.retry();
        },
      }}
      secondaryLabel={t('account.guestKeep')}
      testID="guest-data-dialog"
    />
  );
}
