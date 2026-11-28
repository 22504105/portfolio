import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/account/AuthProvider';
import {
  Button,
  ConfirmDialog,
  Dialog,
  ListRow,
  SectionHeader,
  SyncStatusBadge,
  Text,
  useToast,
} from '@/components/ui';
import { removeFileWhenClosed } from '@/db/DatabaseProvider';
import { useSync } from '@/sync/SyncProvider';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

/**
 * Profile → Account (SPEC §9.2, §18): sign in / create account for a guest; for an account the
 * email, sync status with Retry, change password, log out (keep or remove this device's data) and
 * delete account. Without Supabase settings in the build, says so instead of showing dead buttons.
 */
export function AccountSection() {
  const styles = useStyles();
  const auth = useAuth();
  const sync = useSync();
  const toast = useToast();
  const [logout, setLogout] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!auth.configured) {
    return (
      <View style={styles.group} testID="account-section">
        <SectionHeader title={t('account.title')} />
        <Text variant="label" color="textSecondary">
          {t('account.notConfiguredBody')}
        </Text>
      </View>
    );
  }

  if (!auth.user) {
    return (
      <View style={styles.group} testID="account-section">
        <SectionHeader title={t('account.title')} />
        <Text variant="label" color="textSecondary">
          {t('account.guestHint')}
        </Text>
        <View style={styles.row}>
          <Button
            label={t('account.create')}
            onPress={() => router.push('/account/sign-up')}
            testID="account-create"
          />
          <Button
            label={t('account.signIn')}
            variant="secondary"
            onPress={() => router.push('/account/sign-in')}
            testID="account-sign-in"
          />
        </View>
      </View>
    );
  }

  const user = auth.user;
  const signOut = async (removeData: boolean) => {
    setLogout(false);
    if (removeData) removeFileWhenClosed({ kind: 'user', userId: user.id });
    await auth.signOut();
    toast({ message: t(removeData ? 'account.signedOutRemoved' : 'account.signedOut') });
  };

  return (
    <View style={styles.group} testID="account-section">
      <SectionHeader title={t('account.title')} />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1} testID="account-email">
            {user.email}
          </Text>
          <Text variant="caption" color="textSecondary">
            {sync.pending > 0 ? t('sync.pending', { count: sync.pending }) : t('sync.upToDate')}
          </Text>
        </View>
        <SyncStatusBadge
          status={sync.status === 'local' ? 'saved' : sync.status}
          onRetry={sync.status === 'failed' ? sync.retry : undefined}
          testID="account-sync"
        />
      </View>
      <ListRow
        title={t('account.changePassword')}
        showChevron
        onPress={() => router.push('/reset-password')}
      />
      <ListRow
        title={t('account.logOut')}
        showChevron
        onPress={() => setLogout(true)}
        testID="account-logout"
      />
      <Button
        label={t('account.deleteAccount')}
        variant="destructive"
        onPress={() => setDeleting(true)}
        loading={busy}
        style={styles.start}
        testID="account-delete"
      />

      <Dialog
        open={logout}
        title={t('account.logOutTitle')}
        message={t('account.logOutBody')}
        onClose={() => setLogout(false)}
        primaryAction={{ label: t('account.keepOnDevice'), onPress: () => void signOut(false) }}
        secondaryLabel={t('common.cancel')}
        testID="account-logout-dialog">
        <Button
          label={t('account.removeFromDevice')}
          variant="destructive"
          onPress={() => void signOut(true)}
          fullWidth
          testID="account-logout-remove"
        />
      </Dialog>
      <ConfirmDialog
        open={deleting}
        title={t('account.deleteTitle')}
        message={t('account.deleteBody')}
        confirmLabel={t('account.deleteConfirm')}
        destructive
        onCancel={() => setDeleting(false)}
        onConfirm={async () => {
          setDeleting(false);
          setBusy(true);
          removeFileWhenClosed({ kind: 'user', userId: user.id });
          const r = await auth.deleteAccount();
          setBusy(false);
          toast({ message: r.ok ? t('account.deleted') : t(`account.errors.${r.reason}`) });
        }}
        testID="account-delete-confirm"
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
}));
