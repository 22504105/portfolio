import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  Button,
  Chip,
  EmptyState,
  SearchField,
  SectionHeader,
  Select,
  Text,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { TransactionFilter } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import { addMonths } from '@/domain/calendar';
import { localDay } from '@/domain/dates';
import { monthRange, totalsByCurrency } from '@/domain/finance';
import { longDate } from '@/features/calendar/dateFormat';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

import { TransactionRow } from './TransactionRow';
import { useFinanceCategories, useMoney } from './shared';

type Period = 'this' | 'last' | 'all';
type KindFilter = 'all' | 'income' | 'expense';

/**
 * All transactions (SPEC §14.1, approved design 23-transactions): search, filters for period,
 * kind, category and currency, grouped by day; totals for the filtered set per currency; the
 * repeating templates with a Stop action.
 */
export function TransactionsScreen() {
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const { format } = useMoney();
  const categories = useFinanceCategories();
  const today = localDay(new Date());
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState<Period>('this');
  const [kind, setKind] = useState<KindFilter>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [currency, setCurrency] = useState<string>('all');

  const filter: TransactionFilter = {
    ...(period === 'this'
      ? monthRange(today)
      : period === 'last'
        ? monthRange(addMonths(today, -1))
        : {}),
    ...(kind !== 'all' ? { kind } : {}),
    ...(categoryId !== 'all' ? { categoryId } : {}),
    ...(currency !== 'all' ? { currency } : {}),
    ...(search.trim() ? { search } : {}),
  };
  const key = JSON.stringify(filter);
  const data = useRepoQuery(
    ['transactions', 'recurring_transactions', 'categories'],
    (r) => ({
      rows: r.transactions.list(JSON.parse(key) as TransactionFilter, 1000),
      currencies: r.transactions.currencies().sort(),
      recurring: r.recurring.listActive(),
    }),
    [key],
  );

  // One flat list (day headers + rows) for FlashList: up to 1000 rows stay cheap to scroll.
  type Row = (typeof data.rows)[number];
  const items = useMemo(() => {
    const out: ({ kind: 'day'; day: string } | { kind: 'row'; row: Row })[] = [];
    let day: string | null = null;
    for (const row of data.rows) {
      if (row.occurredOn !== day) {
        day = row.occurredOn;
        out.push({ kind: 'day', day });
      }
      out.push({ kind: 'row', row });
    }
    return out;
  }, [data.rows]);
  const totals = useMemo(() => totalsByCurrency(data.rows), [data.rows]);

  const header = (
    <View style={styles.header}>
      <SearchField
        value={search}
        onChangeText={setSearch}
        placeholder={t('finance.searchPlaceholder')}
        testID="transactions-search"
      />
      <View style={styles.chips}>
        {(['this', 'last', 'all'] as const).map((p) => (
          <Chip
            key={p}
            label={t(`finance.period.${p}`)}
            selected={period === p}
            onPress={() => setPeriod(p)}
          />
        ))}
      </View>
      <View style={styles.chips}>
        {(['all', 'income', 'expense'] as const).map((k) => (
          <Chip
            key={k}
            label={t(`finance.kindFilter.${k}`)}
            selected={kind === k}
            onPress={() => setKind(k)}
            testID={`transactions-kind-${k}`}
          />
        ))}
      </View>
      <Select
        label={t('forms.task.category')}
        value={categoryId}
        options={[
          { value: 'all', label: t('finance.allCategories') },
          ...[...categories.values()].map((c) => ({
            value: c.id,
            label: `${c.name} · ${t(c.scope === 'income' ? 'finance.income' : 'finance.expense')}`,
          })),
        ]}
        onChange={setCategoryId}
      />
      {data.currencies.length > 1 ? (
        <Select
          label={t('finance.currency')}
          value={currency}
          options={[
            { value: 'all', label: t('finance.allCurrencies') },
            ...data.currencies.map((c) => ({ value: c, label: c })),
          ]}
          onChange={setCurrency}
        />
      ) : null}

      {totals.length ? (
        <View style={styles.totals}>
          {totals.map((x) => (
            <Text key={x.currency} variant="label" color="textSecondary">
              {x.currency} ·{' '}
              {t('progress.moneyLine', {
                income: format(x.income, x.currency),
                expense: format(x.expense, x.currency),
              })}{' '}
              → {format(x.net, x.currency, { sign: 'always' })}
            </Text>
          ))}
        </View>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          title={t('finance.noTransactionsTitle')}
          body={
            search || kind !== 'all' || categoryId !== 'all' || currency !== 'all'
              ? t('finance.noMatches')
              : t('finance.noTransactionsBody')
          }
        />
      ) : null}
    </View>
  );

  const footer = data.recurring.length ? (
    <View style={[styles.group, styles.footer]}>
      <SectionHeader title={t('finance.repeating')} />
      {data.recurring.map((r) => {
        const category = r.categoryId ? categories.get(r.categoryId) : undefined;
        return (
          <View key={r.id} style={styles.recurring}>
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {r.description ||
                  category?.name ||
                  t(r.kind === 'income' ? 'finance.income' : 'finance.expense')}
              </Text>
              <Text variant="caption" color="textSecondary">
                {format(r.amountMinor, r.currency)} ·{' '}
                {t(
                  `finance.rrule.${r.rrule.split(';')[0].replace('FREQ=', '').toLowerCase()}` as 'finance.rrule.monthly',
                )}
              </Text>
            </View>
            <Button
              label={t('finance.stopRepeating')}
              variant="quiet"
              onPress={() => {
                repos.recurring.stop(r.id);
                toast({ message: t('finance.repeatingStopped') });
              }}
            />
          </View>
        );
      })}
    </View>
  ) : null;

  return (
    <Screen
      header={<TopBar title={t('finance.transactions')} />}
      scroll={false}
      testID="screen-transactions">
      <FlashList
        data={items}
        keyExtractor={(i) => (i.kind === 'day' ? `d-${i.day}` : i.row.id)}
        getItemType={(i) => i.kind}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) =>
          item.kind === 'day' ? (
            <Text variant="eyebrow" color="textSecondary" style={styles.day}>
              {longDate(item.day)}
            </Text>
          ) : (
            <TransactionRow transaction={item.row} categories={categories} showDate={false} />
          )
        }
        testID="transactions-list"
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.spacing.xl, paddingBottom: t.spacing.md },
  footer: { paddingTop: t.spacing.xl, paddingBottom: t.spacing.xxxl },
  day: { paddingTop: t.spacing.md, paddingBottom: t.spacing.xxs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  totals: { gap: 2 },
  group: { gap: t.spacing.xxs },
  flex: { flex: 1 },
  recurring: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: 56,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
}));
