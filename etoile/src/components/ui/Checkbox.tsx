import { Check } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

export type CheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  /** Required when there is no visible label. */
  accessibilityLabel?: string;
  /** `round` is the task circle used in lists (entity marker for tasks). */
  shape?: 'square' | 'round';
  disabled?: boolean;
  testID?: string;
};

const BOX = 22;

/** Midnight checkbox (approved design: 29-components). */
export function Checkbox({
  checked,
  onChange,
  label,
  accessibilityLabel,
  shape = 'square',
  disabled = false,
  testID,
}: CheckboxProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked, disabled }}
      testID={testID}
      // Without a label the box stays compact in layouts; hitSlop keeps the 48 dp touch target.
      hitSlop={label ? undefined : (theme.touchTarget - BOX) / 2}
      style={[styles.root, label ? styles.withLabel : null]}>
      <View
        style={[
          styles.box,
          shape === 'round' && styles.round,
          checked && styles.boxChecked,
          disabled && styles.boxDisabled,
        ]}>
        {checked ? <Check size={14} color={theme.colors.bg} strokeWidth={2.5} /> : null}
      </View>
      {label ? (
        <Text variant="body" color={disabled ? 'disabledText' : 'text'}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  withLabel: { minHeight: t.touchTarget },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: t.radius.sm,
    borderWidth: 1.5,
    borderColor: t.colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: { borderRadius: t.radius.pill },
  boxChecked: { backgroundColor: t.colors.text },
  boxDisabled: { borderColor: t.colors.disabledText, backgroundColor: t.colors.disabledFill },
}));
