import { CircleAlert, CloudCheck, CloudOff, RefreshCw } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

export type SyncStatus = 'saved' | 'syncing' | 'offline' | 'failed';

export type SyncStatusBadgeProps = {
  status: SyncStatus;
  /** Manual retry, shown when status is `failed` (SPEC §5.4). */
  onRetry?: () => void;
  testID?: string;
};

/** Saved · Syncing · Offline · Sync failed (+ Retry). Wired to the sync engine in Phase 6. */
export function SyncStatusBadge({ status, onRetry, testID }: SyncStatusBadgeProps) {
  const theme = useTheme();
  const styles = useStyles();
  const Icon = { saved: CloudCheck, syncing: RefreshCw, offline: CloudOff, failed: CircleAlert }[
    status
  ];
  const color = status === 'failed' ? 'error' : status === 'saved' ? 'sageDeep' : 'textSecondary';
  const label = translate(`sync.${status}`);

  return (
    <View style={styles.root} testID={testID} accessibilityLiveRegion="polite">
      <Icon size={theme.iconSize.sm} color={theme.colors[color]} strokeWidth={1.75} />
      <Text variant="caption" color={color}>
        {label}
      </Text>
      {status === 'failed' && onRetry ? (
        <Pressable
          onPress={onRetry}
          hitSlop={theme.spacing.sm}
          accessibilityRole="button"
          accessibilityLabel={translate('common.retry')}
          testID={testID ? `${testID}-retry` : undefined}>
          <Text variant="caption" color="primary" style={styles.retry}>
            {translate('common.retry')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs },
  retry: { textDecorationLine: 'underline', marginLeft: t.spacing.xxs },
}));
