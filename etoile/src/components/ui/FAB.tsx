import { Plus } from 'lucide-react-native';
import { Pressable, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

export type FABProps = {
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
  style?: ViewStyle;
};

/**
 * Rosewood Deep rounded-square "+" (SPEC §8: ~48 dp, radius md, cream plus). Used in the tab bar
 * centre slot; may also float over long lists where the tab bar is hidden.
 */
export function FAB({ accessibilityLabel, onPress, testID, style }: FABProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={({ pressed }) => [styles.fab, pressed && styles.pressed, style]}>
      <Plus size={theme.iconSize.lg} color={theme.colors.onPrimary} strokeWidth={2} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  fab: {
    width: t.touchTarget,
    height: t.touchTarget,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...t.shadow.soft,
  },
  pressed: { backgroundColor: t.colors.primaryPressed },
}));
