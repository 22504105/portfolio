import { View } from 'react-native';

import { makeStyles } from '@/theme';

import { Button } from './Button';
import { Text } from './Text';

export type EmptyStateProps = {
  /** Serif italic line, e.g. "Nothing planned for this day". */
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void; variant?: 'primary' | 'secondary' };
  testID?: string;
};

/** Elegant empty state (approved design: 29-system-states). Never a fake 0%. */
export function EmptyState({ title, body, action, testID }: EmptyStateProps) {
  const styles = useStyles();
  return (
    <View style={styles.root} testID={testID}>
      <Text variant="title" align="center" style={styles.title}>
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textSecondary" align="center" style={styles.body}>
          {body}
        </Text>
      ) : null}
      {action ? (
        <Button
          label={action.label}
          onPress={action.onPress}
          variant={action.variant ?? 'secondary'}
          style={styles.action}
          testID={testID ? `${testID}-action` : undefined}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    alignItems: 'center',
    gap: t.spacing.sm,
    paddingVertical: t.spacing.xxl,
    paddingHorizontal: t.spacing.xl,
  },
  // Full width: Android under-measures italic text in a centred column and clips the last word.
  title: { fontFamily: t.typography.display.fontFamily, alignSelf: 'stretch' },
  body: { alignSelf: 'stretch' },
  action: { alignSelf: 'center', marginTop: t.spacing.xs },
}));
