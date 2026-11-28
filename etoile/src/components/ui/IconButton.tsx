import type { LucideIcon } from 'lucide-react-native';
import { Pressable, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

export type IconButtonVariant = 'plain' | 'outline' | 'primary';

export type IconButtonProps = {
  icon: LucideIcon;
  /** Required: icon-only controls must be named for screen readers. */
  accessibilityLabel: string;
  onPress: () => void;
  variant?: IconButtonVariant;
  disabled?: boolean;
  /** Visual size of the button body; the touch target is always ≥ 48 dp. */
  size?: 40 | 48;
  testID?: string;
  style?: ViewStyle;
};

/**
 * Icon-only button. `primary` is the Rosewood Deep rounded square used by the avatar and the
 * tab-bar "+" (SPEC §8); `outline` is the round outlined variant from the component sheet.
 */
export function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  variant = 'plain',
  disabled = false,
  size = 40,
  testID,
  style,
}: IconButtonProps) {
  const theme = useTheme();
  const styles = useStyles();
  const color = disabled
    ? theme.colors.disabledText
    : variant === 'primary'
      ? theme.colors.onPrimary
      : theme.colors.text;
  const hitSlop = Math.max(0, (theme.touchTarget - size) / 2);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size },
        variant === 'outline' && styles.outline,
        variant === 'primary' && styles.primary,
        variant === 'primary' && disabled && styles.primaryDisabled,
        pressed && (variant === 'primary' ? styles.primaryPressed : styles.pressed),
        style,
      ]}>
      <Icon size={theme.iconSize.md} color={color} strokeWidth={1.75} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.pill,
  },
  outline: { borderWidth: t.borderWidth.thin, borderColor: t.colors.border },
  primary: { backgroundColor: t.colors.primary, borderRadius: t.radius.md },
  primaryPressed: { backgroundColor: t.colors.primaryPressed },
  primaryDisabled: { backgroundColor: t.colors.disabledFill },
  pressed: { backgroundColor: t.colors.surfaceAlt },
}));
