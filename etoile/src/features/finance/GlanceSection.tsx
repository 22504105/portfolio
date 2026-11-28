import { router } from 'expo-router';
import { Eye, EyeOff } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Button, IconButton, SectionHeader, Text } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { useRepoQuery } from '@/db/useRepoQuery';
import { localDay } from '@/domain/dates';
import {
  budgetStatus,
  currenciesInUse,
  monthRange,
  spendingByCategory,
  totalsByCurrency,
} from '@/domain/finance';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

import { useFinanceCategories, useMoney } from './shared';

/**
 * Today "Month at a glance" (SPEC §10): net this month per currency, top spending category and the
 * overall budget, with the hide-amounts eye (the same preference as the finance screens).
 */
export function GlanceSection() {
  const styles = useStyles();
  const repos = useRepositories();
  const { format, hidden, defaultCurrency } = useMoney();
  const categories = useFinanceCategories();
  const today = localDay(new Date());
  const range = monthRange(today);
  const data = useRepoQuery(
    ['transactions', 'budgets'],
    (r) => ({
      rows: r.transactions.list(range, 5000),
      budgets: r.budgets.listFor(today.slice(0, 7)),
    }),
    [range.from, range.to],
  );
  const totals = totalsByCurrency(data.rows);
  const currencies = currenciesInUse(data.rows, defaultCurrency);
  const main = currencies[0];
  const top = spendingByCategory(data.rows, main)[0];
  const overall = data.budgets.find((b) => b.categoryId === null && b.currency === main);
  const status = overall ? budgetStatus(overall, data.rows, today) : null;

  return (
    <View style={styles.section} testID="today-glance">
      <View style={styles.headRow}>
        <View style={styles.flex}>
          <SectionHeader title={t('today.glance')} />
        </View>
        <IconButton
          icon={hidden ? EyeOff : Eye}
          accessibilityLabel={t(hidden ? 'finance.showAmounts' : 'finance.hideAmounts')}
          onPress={() => repos.preferences.update({ hideAmounts: !hidden })}
          testID="today-glance-hide"
        />
      </View>
      {totals.length === 0 ? (
        <View style={styles.empty}>
          <Text variant="label" color="textSecondary">
            {t('finance.glanceEmpty')}
          </Text>
          <Button
            label={t('finance.addExpense')}
            variant="secondary"
            onPress={() => router.push({ pathname: '/create/[kind]', params: { kind: 'expense' } })}
            style={styles.start}
            testID="today-glance-add"
          />
        </View>
      ) : (
        <Pressable
          onPress={() => router.push('/progress')}
          accessibilityRole="button"
          accessibilityHint={t('finance.glanceHint')}
          style={styles.body}>
          {totals.map((x) => (
            <View key={x.currency} style={styles.row}>
              <Text variant="label" color="textSecondary" style={styles.flex}>
                {totals.length > 1
                  ? `${t('finance.netThisMonth')} · ${x.currency}`
                  : t('finance.netThisMonth')}
              </Text>
              <Text variant="numeric" color={x.net < 0 ? 'error' : 'primary'}>
                {format(x.net, x.currency, { sign: 'always' })}
              </Text>
            </View>
          ))}
          {top ? (
            <View style={styles.row}>
              <Text variant="label" color="textSecondary" style={styles.flex}>
                {t('finance.topSpending')}
              </Text>
              <Text variant="label">
                {(top.categoryId ? categories.get(top.categoryId)?.name : null) ??
                  t('finance.uncategorised')}{' '}
                · {format(top.amount, main)}
              </Text>
            </View>
          ) : null}
          {overall && status ? (
            <View style={styles.row}>
              <Text variant="label" color="textSecondary" style={styles.flex}>
                {t('finance.overallBudget')}
              </Text>
              <Text variant="label" color={status.state === 'over' ? 'error' : 'text'}>
                {t(`finance.budgetState.${status.state}`, {
                  amount: format(Math.abs(status.remaining), overall.currency),
                })}
              </Text>
            </View>
          ) : null}
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.spacing.xs },
  headRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  empty: { gap: t.spacing.xs },
  start: { alignSelf: 'flex-start' },
  body: { gap: t.spacing.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, minHeight: 32 },
}));
