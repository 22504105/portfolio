import { View } from 'react-native';

import { makeStyles } from '@/theme';

import { Text } from './Text';

export type SectionHeaderProps = {
  title: string;
  /** Right-aligned meta text, e.g. "1 of 4 completed". */
  meta?: string;
  testID?: string;
};

/** Eyebrow section header with a hairline (approved design: 01-today, 29-components). */
export function SectionHeader({ title, meta, testID }: SectionHeaderProps) {
  const styles = useStyles();
  return (
    <View style={styles.root} testID={testID} accessibilityRole="header">
      <Text variant="eyebrow" color="textSecondary" numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.rule} />
      {meta ? (
        <Text variant="eyebrow" color="textSecondary" numberOfLines={1}>
          {meta}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, minHeight: 24 },
  rule: { flex: 1, height: t.borderWidth.hairline, backgroundColor: t.colors.border },
}));
