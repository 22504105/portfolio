import { Search, X } from 'lucide-react-native';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

export type SearchFieldProps = Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> & {
  value: string;
  onChangeText: (text: string) => void;
  testID?: string;
};

/** Pill search input with a clear button (approved design: 29-components, 28-search). */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  testID,
  ...rest
}: SearchFieldProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.root} testID={testID}>
      <Search size={theme.iconSize.sm} color={theme.colors.textSecondary} strokeWidth={1.75} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? translate('common.search')}
        placeholderTextColor={theme.colors.disabledText}
        selectionColor={theme.colors.primary}
        cursorColor={theme.colors.primary}
        accessibilityLabel={placeholder ?? translate('common.search')}
        returnKeyType="search"
        style={styles.input}
        testID={testID ? `${testID}-input` : undefined}
        {...rest}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={theme.spacing.sm}
          accessibilityRole="button"
          accessibilityLabel={translate('common.clear')}
          testID={testID ? `${testID}-clear` : undefined}>
          <X size={theme.iconSize.sm} color={theme.colors.textSecondary} strokeWidth={1.75} />
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.xs,
    minHeight: t.touchTarget,
    paddingHorizontal: t.spacing.md,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  input: { ...t.typography.body, flex: 1, color: t.colors.text, paddingVertical: t.spacing.xs },
}));
