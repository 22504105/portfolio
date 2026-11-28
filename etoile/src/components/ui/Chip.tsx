import { Pressable, View } from 'react-native';

import { makeStyles } from '@/theme';

import { Text } from './Text';

export type ChipTone = 'neutral' | 'blush' | 'primary' | 'sage' | 'misty';

export type ChipProps = {
  label: string;
  /** Filter chips are selectable; static chips (tags, priority) are not. */
  selected?: boolean;
  onPress?: () => void;
  tone?: ChipTone;
  testID?: string;
};

/**
 * Chip. Text is always `text` colour on pastel fills (SPEC §6.2: primary on blush is only 3.7:1);
 * the `primary` tone (Urgent priority, selected filter) uses `onPrimary`.
 */
export function Chip({ label, selected = false, onPress, tone = 'neutral', testID }: ChipProps) {
  const styles = useStyles();
  const effectiveTone: ChipTone = selected ? 'primary' : tone;
  const body = (
    <Text
      variant="label"
      color={effectiveTone === 'primary' ? 'onPrimary' : 'text'}
      numberOfLines={1}>
      {label}
    </Text>
  );
  const toneStyle = [
    styles.chip,
    effectiveTone === 'neutral' && styles.neutral,
    effectiveTone === 'blush' && styles.blush,
    effectiveTone === 'primary' && styles.primary,
    effectiveTone === 'sage' && styles.sage,
    effectiveTone === 'misty' && styles.misty,
  ];

  if (!onPress) {
    return (
      <View style={toneStyle} testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      testID={testID}
      style={({ pressed }) => [...toneStyle, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  chip: {
    minHeight: 32,
    paddingHorizontal: t.spacing.sm,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  neutral: {
    backgroundColor: 'transparent',
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.border,
  },
  blush: { backgroundColor: t.colors.blush },
  primary: { backgroundColor: t.colors.primary },
  sage: { backgroundColor: t.colors.sage },
  misty: { backgroundColor: t.colors.misty },
  pressed: { opacity: 0.85 },
}));
