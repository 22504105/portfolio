import { View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { Button, EmptyState, Text, useToast } from '@/components/ui';
import { useDatabase } from '@/db/DatabaseProvider';
import { useRepoQuery } from '@/db/useRepoQuery';
import { dismissConflict, listConflicts, restoreConflict } from '@/sync/conflicts';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

/**
 * Settings → Data → Sync conflicts (SPEC §5.4): versions that lost last-write-wins (restore or
 * dismiss) and rows the server refused (dismiss). Notes and journal entries never appear here:
 * their losing version is kept as a visible "conflict copy" instead.
 */
export function ConflictsScreen() {
  const styles = useStyles();
  const { db } = useDatabase();
  const toast = useToast();
  const items = useRepoQuery(['sync_conflicts', 'sync_outbox'], () => listConflicts(db), [db]);

  return (
    <Screen header={<TopBar title={t('data.title')} />} testID="screen-conflicts">
      <Text variant="display" accessibilityRole="header">
        {t('sync.conflictsTitle')}
      </Text>
      <Text variant="label" color="textSecondary">
        {t('sync.conflictsBody')}
      </Text>
      {items.length === 0 ? (
        <EmptyState title={t('sync.noConflicts')} />
      ) : (
        items.map((item) => (
          <View key={item.id} style={styles.item} testID={`conflict-${item.id}`}>
            <Text variant="eyebrow" color="textSecondary">
              {t(`sync.tables.${item.tableName}` as 'sync.tables.tasks')} ·{' '}
              {new Date(item.detectedAt).toLocaleString()}
            </Text>
            <Text variant="bodyStrong" numberOfLines={2}>
              {item.label ?? t('sync.untitled')}
            </Text>
            <Text variant="caption" color={item.rejectedReason ? 'error' : 'textSecondary'}>
              {item.rejectedReason ? t('sync.rejected') : t('sync.lostVersion')}
            </Text>
            <View style={styles.actions}>
              {!item.rejectedReason ? (
                <Button
                  label={t('sync.restoreVersion')}
                  variant="secondary"
                  onPress={() => {
                    restoreConflict(db, item, new Date().toISOString());
                    toast({ message: t('sync.restored') });
                  }}
                />
              ) : null}
              <Button
                label={t('sync.dismiss')}
                variant="quiet"
                onPress={() => dismissConflict(db, item.id, new Date().toISOString())}
              />
            </View>
          </View>
        ))
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  item: {
    gap: t.spacing.xxs,
    paddingVertical: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  actions: { flexDirection: 'row', gap: t.spacing.sm },
}));
