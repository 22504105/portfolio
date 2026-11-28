import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

/** `quiet` is a text button in secondary colour (sheet "Cancel" in the approved design). */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'quiet' | 'destructive';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  /** Optional leading icon (a Lucide element sized `iconSize.sm`). */
  icon?: ReactNode;
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
  style?: ViewStyle;
};

/** Pill button (approved design: 29-components). Label never wraps. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  fullWidth = false,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const styles = useStyles();
  const inactive = disabled || loading;

  const labelColor = inactive
    ? 'disabledText'
    : variant === 'primary'
      ? 'onPrimary'
      : variant === 'destructive'
        ? 'error'
        : variant === 'ghost'
          ? 'primary'
          : variant === 'quiet'
            ? 'textSecondary'
            : 'text';

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        (variant === 'ghost' || variant === 'quiet' || variant === 'destructive') && styles.ghost,
        pressed && variant === 'primary' && styles.primaryPressed,
        pressed && variant !== 'primary' && styles.softPressed,
        inactive && variant === 'primary' && styles.primaryDisabled,
        fullWidth && styles.fullWidth,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? theme.colors.onPrimary : theme.colors.primary}
        />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text variant="label" color={labelColor} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  base: {
    minHeight: t.touchTarget,
    paddingHorizontal: t.spacing.xl,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  fullWidth: { alignSelf: 'stretch' },
  primary: { backgroundColor: t.colors.primary },
  primaryPressed: { backgroundColor: t.colors.primaryPressed },
  primaryDisabled: { backgroundColor: t.colors.disabledFill },
  secondary: {
    backgroundColor: 'transparent',
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.border,
  },
  ghost: { backgroundColor: 'transparent', paddingHorizontal: t.spacing.sm },
  softPressed: { backgroundColor: t.colors.surfaceAlt },
  content: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs },
}));
