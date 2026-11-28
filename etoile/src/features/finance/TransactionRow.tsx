import { router } from 'expo-router';
import { RefreshCw } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import type { Category, Transaction } from '@/db/repositories';
import { formatDay } from '@/features/calendar/dateFormat';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { CategoryTile, paymentLabel, useMoney } from './shared';

/** One transaction (approved design 23-transactions): icon, description, category · payment, amount. */
export function TransactionRow({
  transaction: x,
  categories,
  showDate = true,
}: {
  transaction: Transaction;
  categories: ReadonlyMap<string, Category>;
  showDate?: boolean;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const { format } = useMoney();
  const category = x.categoryId ? categories.get(x.categoryId) : undefined;
  const title =
    x.description ||
    category?.name ||
    t(x.kind === 'income' ? 'finance.income' : 'finance.expense');
  const meta = [
    showDate ? formatDay(x.occurredOn, { day: 'numeric', month: 'short' }) : null,
    x.description ? (category?.name ?? null) : null,
    paymentLabel(x.paymentMethod) || null,
  ]
    .filter(Boolean)
    .join(' · ');
  const amount =
    x.kind === 'income'
      ? format(x.amountMinor, x.currency, { sign: 'always' })
      : format(-x.amountMinor, x.currency, { sign: 'always' });
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: x.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${amount}, ${meta}`}
      testID={`transaction-row-${x.id}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <CategoryTile icon={category?.icon} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.metaRow}>
          <Text variant="caption" color="textSecondary" numberOfLines={1} style={styles.shrink}>
            {meta}
          </Text>
          {x.recurringId ? <RefreshCw size={12} color={theme.colors.textSecondary} /> : null}
        </View>
      </View>
      <Text variant="numeric" color={x.kind === 'income' ? 'sageDeep' : 'text'}>
        {amount}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: 60,
    paddingVertical: t.spacing.xs,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
}));
