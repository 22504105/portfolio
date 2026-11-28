import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { BottomSheet, Button, Text } from '@/components/ui';
import { QUICK_CREATE_ITEMS } from '@/features/quick-create/items';
import { t } from '@/i18n';
import { useUiStore } from '@/stores/ui';
import { makeStyles } from '@/theme';

import { QuickCreateBadge } from './QuickCreateBadge';

/** The "+" sheet: Task, Event, Note, Journal entry, Idea, Project, Goal, Habit, Expense, Income. */
export function QuickCreateSheet() {
  const styles = useStyles();
  const open = useUiStore((s) => s.quickCreateOpen);
  const close = useUiStore((s) => s.closeQuickCreate);

  return (
    <BottomSheet
      open={open}
      onClose={close}
      title={t('quickCreate.title')}
      testID="quick-create-sheet">
      <View style={styles.grid}>
        {QUICK_CREATE_ITEMS.map((item) => (
          <Pressable
            key={item.kind}
            onPress={() => {
              close();
              router.push({ pathname: '/create/[kind]', params: { kind: item.kind } });
            }}
            accessibilityRole="button"
            accessibilityLabel={t(item.labelKey)}
            testID={`quick-create-${item.kind}`}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <QuickCreateBadge item={item} />
            <Text variant="body" numberOfLines={2} style={styles.label}>
              {t(item.labelKey)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Button
        label={t('common.cancel')}
        variant="quiet"
        onPress={close}
        style={styles.cancel}
        testID="quick-create-cancel"
      />
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.spacing.xxs },
  item: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: t.touchTarget + t.spacing.sm,
    paddingRight: t.spacing.xs,
    borderRadius: t.radius.md,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  label: { flexShrink: 1 },
  cancel: { alignSelf: 'center' },
}));
