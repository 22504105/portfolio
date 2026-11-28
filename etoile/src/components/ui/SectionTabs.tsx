import { Pressable, ScrollView } from 'react-native';

import { makeStyles } from '@/theme';

import { Text } from './Text';

export type SectionTabsProps<V extends string> = {
  tabs: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  accessibilityLabel: string;
  testID?: string;
};

/**
 * Horizontally scrolling section tabs: plain labels, the selected one in a Rosewood Deep pill
 * (approved design: 10-studio-overview, 17-progress-overview). Used at the top of Studio and
 * Progress (SPEC §8). For two-to-three fixed options use SegmentedControl instead.
 */
export function SectionTabs<V extends string>({
  tabs,
  value,
  onChange,
  accessibilityLabel,
  testID,
}: SectionTabsProps<V>) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      testID={testID}>
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            onPress={() => onChange(tab.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={testID ? `${testID}-${tab.value}` : undefined}
            style={({ pressed }) => [
              styles.tab,
              selected && styles.selected,
              pressed && !selected && styles.pressed,
            ]}>
            <Text variant="bodyStrong" color={selected ? 'onPrimary' : 'text'} numberOfLines={1}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  row: { gap: t.spacing.xxs, paddingRight: t.spacing.lg },
  tab: {
    minHeight: 40,
    paddingHorizontal: t.spacing.md,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: t.colors.primary },
  pressed: { backgroundColor: t.colors.surfaceAlt },
}));
