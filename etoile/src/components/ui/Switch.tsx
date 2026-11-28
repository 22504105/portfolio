import { Switch as RNSwitch, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

export type SwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  testID?: string;
};

/** Settings row with a native switch tinted Rosewood Deep (approved design: 29-components). */
export function Switch({
  value,
  onValueChange,
  label,
  description,
  disabled = false,
  testID,
}: SwitchProps) {
  const theme = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.root}>
      <View style={styles.text}>
        <Text variant="body" color={disabled ? 'disabledText' : 'text'}>
          {label}
        </Text>
        {description ? (
          <Text variant="caption" color="textSecondary">
            {description}
          </Text>
        ) : null}
      </View>
      <RNSwitch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityHint={description}
        trackColor={{ false: theme.colors.disabledFill, true: theme.colors.primary }}
        thumbColor={theme.colors.surface}
        ios_backgroundColor={theme.colors.disabledFill}
        testID={testID}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    minHeight: t.touchTarget,
  },
  text: { flex: 1, gap: 2 },
}));
