import { useState, type Ref } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

type TextInputHandle = React.ComponentRef<typeof TextInput>;

export type TextFieldProps = Omit<TextInputProps, 'style' | 'editable' | 'ref'> & {
  ref?: Ref<TextInputHandle>;
  label: string;
  error?: string;
  hint?: string;
  disabled?: boolean;
  testID?: string;
};

/** Underlined text field with an eyebrow label (approved design: 29-components). */
export function TextField({
  ref,
  label,
  error,
  hint,
  disabled = false,
  testID,
  onFocus,
  onBlur,
  multiline,
  ...inputProps
}: TextFieldProps) {
  const theme = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.root} testID={testID}>
      <Text
        variant="eyebrow"
        color={disabled ? 'disabledText' : focused ? 'text' : 'textSecondary'}
        nativeID={testID ? `${testID}-label` : undefined}>
        {label}
      </Text>
      <TextInput
        ref={ref}
        editable={!disabled}
        multiline={multiline}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        accessibilityState={{ disabled }}
        placeholderTextColor={theme.colors.disabledText}
        selectionColor={theme.colors.primary}
        cursorColor={theme.colors.primary}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline && styles.multiline,
          focused && styles.inputFocused,
          error ? styles.inputError : null,
          disabled && styles.inputDisabled,
        ]}
        testID={testID ? `${testID}-input` : undefined}
        {...inputProps}
      />
      {error ? (
        <Text variant="caption" color="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textSecondary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.xxs },
  input: {
    ...t.typography.body,
    color: t.colors.text,
    minHeight: t.touchTarget,
    paddingVertical: t.spacing.xs,
    borderBottomWidth: t.borderWidth.thin,
    borderBottomColor: t.colors.border,
  },
  multiline: { minHeight: t.touchTarget * 2, textAlignVertical: 'top' },
  inputFocused: { borderBottomColor: t.colors.text },
  inputError: { borderBottomColor: t.colors.error },
  inputDisabled: { color: t.colors.disabledText },
}));
