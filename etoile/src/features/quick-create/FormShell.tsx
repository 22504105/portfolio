import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

/**
 * Quick-create form page: Cancel · serif title · Save (approved designs 07-create-task,
 * 20-create-habit). Keyboard-aware; Android back cancels like the Cancel button.
 */
export function FormShell({
  title,
  saveLabel,
  onSave,
  saving = false,
  children,
  testID,
}: {
  title: string;
  saveLabel: string;
  onSave: () => void;
  saving?: boolean;
  children: ReactNode;
  testID?: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const cancel = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.root, { paddingTop: insets.top }]}
      testID={testID}>
      <View style={styles.header}>
        <Pressable
          onPress={cancel}
          hitSlop={theme.spacing.sm}
          accessibilityRole="button"
          testID="form-cancel"
          style={styles.side}>
          <Text variant="body" color="textSecondary">
            {t('common.cancel')}
          </Text>
        </Pressable>
        <Text variant="title" style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        <Pressable
          onPress={onSave}
          disabled={saving}
          hitSlop={theme.spacing.sm}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
          testID="form-save"
          style={[styles.side, styles.right]}>
          <Text variant="bodyStrong" color={saving ? 'disabledText' : 'primary'}>
            {saveLabel}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + theme.spacing.xxxl },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Label on the left, control on the right, hairline below. */
export function FormRow({
  label,
  children,
  stacked = false,
  testID,
}: {
  label: string;
  children: ReactNode;
  /** Label above the control (chip groups, segmented controls). */
  stacked?: boolean;
  testID?: string;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.row, stacked && styles.rowStacked]} testID={testID}>
      <Text variant={stacked ? 'eyebrow' : 'body'} color={stacked ? 'textSecondary' : 'text'}>
        {label}
      </Text>
      <View style={stacked ? undefined : styles.rowControl}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: t.spacing.lg,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  side: { minWidth: 72, minHeight: t.touchTarget, justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center', fontFamily: t.typography.display.fontFamily },
  content: { paddingHorizontal: t.spacing.lg, paddingTop: t.spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.spacing.sm,
    minHeight: 56,
    paddingVertical: t.spacing.xs,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  rowStacked: { flexDirection: 'column', alignItems: 'stretch', gap: t.spacing.xs },
  rowControl: { flexShrink: 1, alignItems: 'flex-end' },
}));
