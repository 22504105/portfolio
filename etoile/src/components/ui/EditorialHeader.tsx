import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';

import { Text } from './Text';

export type EditorialHeaderProps = {
  eyebrow?: string;
  headline: string;
  /** Line under the headline, e.g. the date. */
  subtitle?: string;
  /** Optional italic serif line (quote / mood). */
  quote?: string;
  /** Right-aligned element (ring, action). */
  action?: ReactNode;
  size?: 'display' | 'headline';
  testID?: string;
};

/** Magazine-page header: eyebrow → serif headline → body (SPEC §6.1). */
export function EditorialHeader({
  eyebrow,
  headline,
  subtitle,
  quote,
  action,
  size = 'display',
  testID,
}: EditorialHeaderProps) {
  const styles = useStyles();
  return (
    <View style={styles.root} testID={testID}>
      <View style={styles.text}>
        {eyebrow ? (
          <Text variant="eyebrow" color="textSecondary">
            {eyebrow}
          </Text>
        ) : null}
        <Text variant={size} accessibilityRole="header">
          {headline}
        </Text>
        {subtitle ? (
          <Text variant="label" color="textSecondary">
            {subtitle}
          </Text>
        ) : null}
        {quote ? (
          <Text variant="diary" color="textSecondary">
            {quote}
          </Text>
        ) : null}
      </View>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.md },
  text: { flex: 1, gap: t.spacing.xxs },
  action: { paddingTop: t.spacing.xs },
}));
