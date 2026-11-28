import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles } from '@/theme';

export type ScreenProps = {
  children: ReactNode;
  /** Sticky element above the scroll area (AppHeader / TopBar). */
  header?: ReactNode;
  scroll?: boolean;
  testID?: string;
};

/** Page container: cream background, safe area on top, 20dp side gutters. */
export function Screen({ children, header, scroll = true, testID }: ScreenProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID={testID}>
      {header ? <View style={styles.header}>{header}</View> : null}
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill]}>{children}</View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  header: { paddingHorizontal: t.spacing.lg },
  content: { paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.xxxl, gap: t.spacing.xl },
  fill: { flex: 1 },
}));
