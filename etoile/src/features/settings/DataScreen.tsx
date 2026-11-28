import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  ConfirmDialog,
  Dialog,
  ListRow,
  SectionHeader,
  SyncStatusBadge,
  Text,
  useToast,
} from '@/components/ui';
import { useDatabase } from '@/db/DatabaseProvider';
import type { ValidationResult } from '@/services/backup';
import {
  pickBackup,
  restoreWithSafetyCopy,
  saveBackupFile,
  shareFile,
} from '@/services/backupFiles';
import { t } from '@/i18n';
import { listConflicts } from '@/sync/conflicts';
import { restampAllForPush } from '@/sync/engine';
import { useSync } from '@/sync/SyncProvider';
import { useRepoQuery } from '@/db/useRepoQuery';
import { makeStyles } from '@/theme';

type Validated = Extract<ValidationResult, { ok: true }>;

/**
 * Profile → Data (SPEC §18, approved design 27-data): sync status, full JSON export, backup to the
 * device, restore from a backup file (validated first; replaces current data only after explicit
 * confirmation and after saving a copy of the current data). CSV export, removing data and account
 * deletion arrive with Phases 5–6 and are not shown before they work.
 */
export function DataScreen() {
  const styles = useStyles();
  const { db, userId } = useDatabase();
  const toast = useToast();
  const sync = useSync();
  const conflictCount = useRepoQuery(['sync_conflicts'], () => listConflicts(db).length, [db]);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Validated | null>(null);
  const [safetyCopy, setSafetyCopy] = useState<Awaited<ReturnType<typeof saveBackupFile>> | null>(
    null,
  );
  const appVersion = Constants.expoConfig?.version ?? '0.0.0';

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      console.error('[data] operation failed', error);
      toast({ message: t('data.failed') });
    } finally {
      setBusy(false);
    }
  };

  const exportAll = () =>
    run(async () => {
      const file = await saveBackupFile(db, appVersion, 'etoile-export');
      if (!(await shareFile(file, t('data.exportTitle')))) toast({ message: t('data.savedOnly') });
    });

  const backup = () =>
    run(async () => {
      await saveBackupFile(db, appVersion);
      toast({ message: t('data.backupSaved') });
    });

  const chooseRestore = () =>
    run(async () => {
      const result = await pickBackup();
      if (!result) return;
      if (!result.ok) {
        toast({ message: t(`data.invalid.${result.reason}`) });
        return;
      }
      setPending(result);
    });

  const confirmRestore = () => {
    const validated = pending;
    setPending(null);
    if (!validated) return;
    run(async () => {
      const copy = await restoreWithSafetyCopy(db, validated, userId, appVersion);
      // Signed in: the restored rows become the newest versions and go to the cloud.
      if (sync.status !== 'local') {
        restampAllForPush({ db, now: () => new Date().toISOString() });
        sync.retry();
      }
      setSafetyCopy(copy);
    });
  };

  const counts = pending?.summary.counts ?? {};
  const restoreMessage = pending
    ? t('data.restoreMessage', {
        date: new Date(pending.summary.exportedAt).toLocaleString(),
        tasks: counts.tasks ?? 0,
        events: counts.events ?? 0,
        habits: counts.habits ?? 0,
      })
    : '';

  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-data">
      <Text variant="display" accessibilityRole="header">
        {t('data.title')}
      </Text>

      <View style={styles.group}>
        <SectionHeader title={t('data.sync')} />
        <View style={styles.syncRow}>
          <View style={styles.flex}>
            <Text variant="body">
              {sync.status === 'local' ? t('data.savedOnDevice') : t(`sync.status.${sync.status}`)}
            </Text>
            <Text variant="caption" color="textSecondary">
              {sync.status === 'local'
                ? t('data.syncGuest')
                : sync.lastError && sync.status === 'failed'
                  ? t('sync.failedHint')
                  : sync.lastSyncedAt
                    ? t('sync.lastSynced', {
                        time: new Date(sync.lastSyncedAt).toLocaleTimeString(),
                      })
                    : t('sync.pending', { count: sync.pending })}
            </Text>
          </View>
          <SyncStatusBadge
            status={sync.status === 'local' ? 'saved' : sync.status}
            onRetry={sync.status === 'failed' || sync.status === 'offline' ? sync.retry : undefined}
            testID="data-sync-status"
          />
        </View>
        <ListRow
          title={t('sync.conflictsTitle')}
          subtitle={
            conflictCount
              ? t('sync.conflictsCount', { count: conflictCount })
              : t('sync.noConflicts')
          }
          showChevron
          onPress={() => router.push('/settings/conflicts')}
          testID="data-conflicts"
        />
      </View>

      <View style={styles.group}>
        <SectionHeader title={t('data.export')} />
        <ListRow
          title={t('data.exportJson')}
          subtitle={t('data.exportJsonBody')}
          showChevron
          onPress={exportAll}
          testID="data-export"
        />
      </View>

      <View style={styles.group}>
        <SectionHeader title={t('data.backup')} />
        <ListRow
          title={t('data.createBackup')}
          subtitle={t('data.createBackupBody')}
          showChevron
          onPress={backup}
          testID="data-backup"
        />
        <ListRow
          title={t('data.restore')}
          subtitle={t('data.restoreBody')}
          showChevron
          onPress={chooseRestore}
          testID="data-restore"
        />
      </View>

      <ConfirmDialog
        open={pending !== null}
        title={t('data.restoreTitle')}
        message={restoreMessage}
        confirmLabel={t('data.restoreConfirm')}
        onConfirm={confirmRestore}
        onCancel={() => setPending(null)}
        destructive
        testID="data-restore-confirm"
      />
      <Dialog
        open={safetyCopy !== null}
        title={t('data.restoredTitle')}
        message={t('data.restoredBody')}
        onClose={() => {
          setSafetyCopy(null);
          router.replace('/');
        }}
        primaryAction={{
          label: t('data.shareSafetyCopy'),
          onPress: () => {
            const copy = safetyCopy;
            setSafetyCopy(null);
            if (copy) shareFile(copy, t('data.exportTitle')).catch(() => {});
            router.replace('/');
          },
        }}
        secondaryLabel={t('common.close')}
        testID="data-restored"
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.spacing.xxs },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: t.touchTarget,
  },
  flex: { flex: 1 },
}));
