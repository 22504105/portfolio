import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';

export type CardProps = {
  children: ReactNode;
  style?: ViewStyle;
  testID?: string;
};

/** Use sparingly (SPEC §6.1): hairline border, small radius, no shadow. */
export function Card({ children, style, testID }: CardProps) {
  const styles = useStyles();
  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: t.borderWidth.hairline,
    borderColor: t.colors.border,
    padding: t.spacing.md,
  },
}));
