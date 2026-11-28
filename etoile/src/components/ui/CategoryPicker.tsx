import { View } from 'react-native';

import { makeStyles } from '@/theme';

import { Chip } from './Chip';
import { Text } from './Text';

export type CategoryOption = { id: string; name: string };

export type CategoryPickerProps = {
  label: string;
  categories: readonly CategoryOption[];
  /** Selected ids. Single-select pickers pass at most one. */
  selected: readonly string[];
  onChange: (selected: string[]) => void;
  multiple?: boolean;
  testID?: string;
};

/** Wrapping chip group for categories, interests and filters. */
export function CategoryPicker({
  label,
  categories,
  selected,
  onChange,
  multiple = false,
  testID,
}: CategoryPickerProps) {
  const styles = useStyles();
  const toggle = (id: string) => {
    const isSelected = selected.includes(id);
    if (multiple) {
      onChange(isSelected ? selected.filter((s) => s !== id) : [...selected, id]);
    } else {
      onChange(isSelected ? [] : [id]);
    }
  };
  return (
    <View style={styles.root} testID={testID}>
      <Text variant="eyebrow" color="textSecondary">
        {label}
      </Text>
      <View style={styles.chips} accessibilityRole={multiple ? undefined : 'radiogroup'}>
        {categories.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            selected={selected.includes(c.id)}
            onPress={() => toggle(c.id)}
            testID={testID ? `${testID}-${c.id}` : undefined}
          />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
}));
