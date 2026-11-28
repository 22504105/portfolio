import { CircleAlert } from 'lucide-react-native';
import { View } from 'react-native';

import { t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { Text } from './Text';

export type ErrorStateProps = {
  title: string;
  /** Plain-language explanation; never a raw error message or stack. */
  body?: string;
  onRetry?: () => void;
  testID?: string;
};

export function ErrorState({ title, body, onRetry, testID }: ErrorStateProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.root} testID={testID} accessibilityRole="alert">
      <CircleAlert size={theme.iconSize.lg} color={theme.colors.error} strokeWidth={1.5} />
      <Text variant="title" align="center" style={styles.text}>
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textSecondary" align="center" style={styles.text}>
          {body}
        </Text>
      ) : null}
      {onRetry ? (
        <Button
          label={translate('common.retry')}
          onPress={onRetry}
          variant="secondary"
          style={styles.action}
          testID={testID ? `${testID}-retry` : undefined}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { alignItems: 'center', gap: t.spacing.sm, padding: t.spacing.xl },
  action: { alignSelf: 'center', marginTop: t.spacing.xs },
  text: { alignSelf: 'stretch' },
}));
