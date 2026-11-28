import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { BottomSheet } from './BottomSheet';
import { Text } from './Text';

export type SelectOption<V extends string> = { value: V; label: string };

export type SelectProps<V extends string> = {
  label: string;
  value: V | null;
  options: readonly SelectOption<V>[];
  onChange: (value: V) => void;
  placeholder?: string;
  disabled?: boolean;
  testID?: string;
};

/** Form row "Label ............ Value ⌄" that opens a sheet with the options. */
export function Select<V extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  testID,
}: SelectProps<V>) {
  const theme = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? placeholder ?? translate('common.select')}`}
        accessibilityState={{ disabled, expanded: open }}
        testID={testID}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Text variant="body" color={disabled ? 'disabledText' : 'text'}>
          {label}
        </Text>
        <View style={styles.value}>
          <Text variant="body" color={current ? 'primary' : 'textSecondary'} numberOfLines={1}>
            {current?.label ?? placeholder ?? translate('common.select')}
          </Text>
          <ChevronDown size={theme.iconSize.sm} color={theme.colors.textSecondary} />
        </View>
      </Pressable>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={label}>
        <View accessibilityRole="radiogroup">
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                testID={testID ? `${testID}-option-${option.value}` : undefined}
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
                <Text variant="body">{option.label}</Text>
                {selected ? <Check size={theme.iconSize.md} color={theme.colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.spacing.md,
    minHeight: t.touchTarget,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  value: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs, flexShrink: 1 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: t.touchTarget,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
}));
