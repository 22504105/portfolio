import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

export type ListRowProps = {
  title: string;
  subtitle?: string;
  /** Leading element: marker, checkbox, icon badge. */
  leading?: ReactNode;
  /** Trailing value text (time, amount) or element. */
  trailing?: ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  /** Hairline under the row (default true). */
  divider?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

/** Hairline-separated row — the default way to list things (SPEC §6.1). */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  showChevron = false,
  divider = true,
  accessibilityHint,
  testID,
}: ListRowProps) {
  const theme = useTheme();
  const styles = useStyles();
  const content = (
    <>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textSecondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {typeof trailing === 'string' ? (
        <Text variant="numeric" color="textSecondary">
          {trailing}
        </Text>
      ) : (
        trailing
      )}
      {showChevron ? (
        <ChevronRight size={theme.iconSize.sm} color={theme.colors.textSecondary} />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View style={[styles.root, divider && styles.divider]} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      testID={testID}
      style={({ pressed }) => [styles.root, divider && styles.divider, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: t.touchTarget + t.spacing.xs,
    paddingVertical: t.spacing.sm,
  },
  divider: { borderBottomWidth: t.borderWidth.hairline, borderBottomColor: t.colors.border },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  leading: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
}));
