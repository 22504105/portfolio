import { Pressable, View } from 'react-native';

import { makeStyles } from '@/theme';

import { Text } from './Text';

export type SegmentedControlProps<V extends string> = {
  segments: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  accessibilityLabel: string;
  testID?: string;
};

/** Pill segmented control (Studio / Progress sections, calendar views). */
export function SegmentedControl<V extends string>({
  segments,
  value,
  onChange,
  accessibilityLabel,
  testID,
}: SegmentedControlProps<V>) {
  const styles = useStyles();
  return (
    <View
      style={styles.root}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      testID={testID}>
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <Pressable
            key={segment.value}
            onPress={() => onChange(segment.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={testID ? `${testID}-${segment.value}` : undefined}
            style={[styles.segment, selected && styles.selected]}>
            <Text
              variant="label"
              color={selected ? 'onPrimary' : 'text'}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}>
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    backgroundColor: t.colors.surfaceAlt,
    borderRadius: t.radius.pill,
    padding: 2,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: t.spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.pill,
  },
  selected: { backgroundColor: t.colors.primary },
}));
