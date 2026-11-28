import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { G, Line, Rect } from 'react-native-svg';

import {
  Button,
  Chip,
  EmptyState,
  IconButton,
  ProgressBar,
  SectionHeader,
  Text,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import { useRepoQuery } from '@/db/useRepoQuery';
import { addMonths } from '@/domain/calendar';
import { localDay } from '@/domain/dates';
import {
  budgetStatus,
  currenciesInUse,
  monthlyTrend,
  monthRange,
  savingsProgress,
  spendingByCategory,
  totalsByCurrency,
} from '@/domain/finance';
import { formatDay } from '@/features/calendar/dateFormat';
import { shareTransactionsCsv } from '@/services/csvExport';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { TransactionRow } from './TransactionRow';
import { useEnsureFinanceCategories, useFinanceCategories, useMoney } from './shared';

/**
 * Finance overview in Progress (SPEC §14.2, approved design 22-finance): for one currency at a
 * time — income, expenses and "Net this month", spending by category, a six-month trend drawn
 * with react-native-svg, budgets remaining, savings progress and recent transactions. Amounts can
 * be hidden (eye button = the "hide amounts" preference).
 */
export function FinanceOverview() {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const { format, hidden, defaultCurrency } = useMoney();
  const categories = useFinanceCategories();
  useEnsureFinanceCategories();
  const today = localDay(new Date());
  const [month, setMonth] = useState(today);
  const [picked, setPicked] = useState<string | null>(null);
  const range = monthRange(month);

  const data = useRepoQuery(
    ['transactions', 'budgets', 'savings_goals', 'savings_entries'],
    (r) => {
      const trendFrom = monthRange(addMonths(range.from, -5)).from;
      const window = r.transactions.list({ from: trendFrom, to: range.to }, 5000);
      const inMonth = window.filter((x) => x.occurredOn >= range.from);
      return {
        window,
        inMonth,
        all: r.transactions.currencies(),
        budgets: r.budgets.listFor(range.from.slice(0, 7)),
        savings: r.savings.list().map((g) => ({
          goal: g,
          progress: savingsProgress(g.targetMinor, r.savings.entries(g.id)),
        })),
      };
    },
    [range.from, range.to],
  );

  const currencies = currenciesInUse(
    data.all.map((currency) => ({ currency })),
    defaultCurrency,
  );
  const currency = picked && currencies.includes(picked) ? picked : currencies[0];
  const totals = totalsByCurrency(data.inMonth).find((x) => x.currency === currency) ?? {
    currency,
    income: 0,
    expense: 0,
    net: 0,
  };
  const spending = spendingByCategory(data.inMonth, currency);
  const trend = monthlyTrend(data.window, currency, range.from, 6);
  const budgets = data.budgets.filter((b) => b.currency === currency);
  const savings = data.savings.filter((s) => s.goal.currency === currency);
  const recent = data.inMonth.filter((x) => x.currency === currency).slice(0, 5);
  const empty = data.all.length === 0 && data.savings.length === 0 && data.budgets.length === 0;

  const toggleHidden = () => repos.preferences.update({ hideAmounts: !hidden });
  const exportCsv = async () => {
    const rows = repos.transactions.list({}, 100_000);
    if (!rows.length) {
      toast({ message: t('finance.nothingToExport') });
      return;
    }
    const ok = await shareTransactionsCsv(rows, categories, new Date());
    if (!ok) toast({ message: t('finance.shareUnavailable') });
  };

  return (
    <View style={styles.root} testID="finance-overview">
      <View style={styles.nav}>
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel={t('calendar.previous')}
          onPress={() => setMonth(addMonths(month, -1))}
          testID="finance-prev"
        />
        <Text variant="title" style={styles.flex} align="center">
          {formatDay(range.from, { month: 'long', year: 'numeric' })}
        </Text>
        <IconButton
          icon={ChevronRight}
          accessibilityLabel={t('calendar.next')}
          onPress={() => setMonth(addMonths(month, 1))}
          disabled={range.from.slice(0, 7) >= today.slice(0, 7)}
          testID="finance-next"
        />
        <IconButton
          icon={hidden ? EyeOff : Eye}
          accessibilityLabel={t(hidden ? 'finance.showAmounts' : 'finance.hideAmounts')}
          onPress={toggleHidden}
          testID="finance-hide"
        />
      </View>

      {currencies.length > 1 ? (
        <View style={styles.chips}>
          {currencies.map((c) => (
            <Chip key={c} label={c} selected={c === currency} onPress={() => setPicked(c)} />
          ))}
        </View>
      ) : null}

      {empty ? <EmptyState title={t('finance.emptyTitle')} body={t('finance.emptyBody')} /> : null}

      <View style={styles.figures}>
        <Figure
          label={t('finance.income')}
          value={format(totals.income, currency)}
          tone="sageDeep"
        />
        <Figure label={t('finance.expenses')} value={format(totals.expense, currency)} />
        <Figure
          label={t('finance.netThisMonth')}
          value={format(totals.net, currency, { sign: 'always' })}
          tone={totals.net < 0 ? 'error' : 'primary'}
        />
      </View>
      <View style={styles.actions}>
        <Button
          label={t('finance.addExpense')}
          icon={<Plus size={theme.iconSize.sm} color={theme.colors.onPrimary} />}
          onPress={() => router.push({ pathname: '/create/[kind]', params: { kind: 'expense' } })}
          testID="finance-add-expense"
        />
        <Button
          label={t('finance.addIncome')}
          variant="secondary"
          onPress={() => router.push({ pathname: '/create/[kind]', params: { kind: 'income' } })}
          testID="finance-add-income"
        />
      </View>

      {spending.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('finance.spendingByCategory')} />
          <View
            style={styles.stack}
            accessible
            accessibilityLabel={t('finance.spendingByCategory')}>
            {spending.map((s, i) => (
              <View
                key={s.categoryId ?? 'none'}
                style={{
                  flex: s.share,
                  backgroundColor: theme.colors.chart[i % theme.colors.chart.length],
                }}
              />
            ))}
          </View>
          <View style={styles.legend}>
            {spending.map((s, i) => (
              <View key={s.categoryId ?? 'none'} style={styles.legendItem}>
                <View
                  style={[
                    styles.legendDot,
                    { backgroundColor: theme.colors.chart[i % theme.colors.chart.length] },
                  ]}
                />
                <Text variant="label" style={styles.flex} numberOfLines={1}>
                  {s.categoryId
                    ? (categories.get(s.categoryId)?.name ?? '—')
                    : t('finance.uncategorised')}
                </Text>
                <Text variant="label" color="textSecondary">
                  {format(s.amount, currency)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {trend.some((m) => m.income || m.expense) ? (
        <View style={styles.section}>
          <SectionHeader title={t('finance.lastSixMonths')} />
          <TrendChart trend={trend} hidden={hidden} />
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader
          title={t('finance.budgets')}
          meta={t('finance.manage')}
          onMetaPress={() => router.push('/finance/budgets')}
        />
        {budgets.length ? (
          budgets.map((b) => {
            const status = budgetStatus(b, data.inMonth, range.from);
            const name = b.categoryId
              ? (categories.get(b.categoryId)?.name ?? '—')
              : t('finance.overallBudget');
            return (
              <View key={b.id} style={styles.budget}>
                <View style={styles.rowBetween}>
                  <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
                    {name}
                  </Text>
                  <Text variant="label" color="textSecondary">
                    {t('finance.spentOf', {
                      spent: format(status.spent, b.currency),
                      total: format(b.amountMinor, b.currency),
                    })}
                  </Text>
                </View>
                <ProgressBar value={Math.min(1, status.ratio)} accessibilityLabel={name} />
                <Text variant="caption" color={status.state === 'over' ? 'error' : 'textSecondary'}>
                  {t(`finance.budgetState.${status.state}`, {
                    amount: format(Math.abs(status.remaining), b.currency),
                  })}
                </Text>
              </View>
            );
          })
        ) : (
          <Text variant="label" color="textSecondary">
            {t('finance.noBudgets')}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader
          title={t('finance.savings')}
          meta={t('finance.manage')}
          onMetaPress={() => router.push('/finance/savings')}
        />
        {savings.length ? (
          savings.map(({ goal, progress }) => (
            <Pressable
              key={goal.id}
              onPress={() => router.push({ pathname: '/savings/[id]', params: { id: goal.id } })}
              accessibilityRole="button"
              style={styles.budget}>
              <View style={styles.rowBetween}>
                <Text variant="title" numberOfLines={1} style={styles.flex}>
                  {goal.name}
                </Text>
                <Text variant="caption" color="textSecondary">
                  {Math.round(progress.ratio * 100)}%
                </Text>
              </View>
              <ProgressBar value={progress.ratio} tone="sage" accessibilityLabel={goal.name} />
              <Text variant="caption" color="textSecondary">
                {format(progress.saved, goal.currency)} / {format(goal.targetMinor, goal.currency)}
              </Text>
            </Pressable>
          ))
        ) : (
          <Text variant="label" color="textSecondary">
            {t('finance.noSavings')}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader
          title={t('finance.recent')}
          meta={t('finance.seeAll')}
          onMetaPress={() => router.push('/finance/transactions')}
        />
        {recent.length ? (
          recent.map((x) => <TransactionRow key={x.id} transaction={x} categories={categories} />)
        ) : (
          <Text variant="label" color="textSecondary">
            {t('finance.noTransactionsMonth')}
          </Text>
        )}
      </View>

      <Button
        label={t('finance.exportCsv')}
        variant="secondary"
        onPress={exportCsv}
        style={styles.center}
        testID="finance-export"
      />
      {preferences && currencies.length > 1 ? (
        <Text variant="caption" color="textSecondary" align="center">
          {t('finance.perCurrencyNote')}
        </Text>
      ) : null}
    </View>
  );
}

function Figure({
  label,
  value,
  tone = 'text',
}: {
  label: string;
  value: string;
  tone?: 'text' | 'primary' | 'sageDeep' | 'error';
}) {
  const styles = useStyles();
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="eyebrow" color="textSecondary" numberOfLines={1}>
        {label}
      </Text>
      <Text
        variant="numeric"
        color={tone}
        style={styles.figureValue}
        numberOfLines={1}
        adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

/** Six-month income/expense bars (SPEC §14.2), plain react-native-svg — no chart library. */
function TrendChart({
  trend,
  hidden,
}: {
  trend: { month: string; income: number; expense: number }[];
  hidden: boolean;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const height = 140;
  const max = Math.max(1, ...trend.flatMap((m) => [m.income, m.expense]));
  const slot = width / trend.length;
  const bar = Math.min(16, slot / 3);
  const scale = (v: number) => (hidden ? 0 : (v / max) * (height - 8));
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={t('finance.trendA11y')}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Line
            x1={0}
            x2={width}
            y1={height - 0.5}
            y2={height - 0.5}
            stroke={theme.colors.border}
          />
          {trend.map((m, i) => {
            const x = i * slot + slot / 2;
            const e = scale(m.expense);
            const inc = scale(m.income);
            return (
              <G key={m.month}>
                <Rect
                  x={x - bar - 2}
                  y={height - e}
                  width={bar}
                  height={e}
                  rx={2}
                  fill={theme.colors.primary}
                />
                {inc > 0 ? (
                  <Rect
                    x={x + 2}
                    y={height - inc}
                    width={bar}
                    height={inc}
                    rx={2}
                    fill="none"
                    stroke={theme.colors.sageDeep}
                    strokeWidth={1.5}
                  />
                ) : null}
              </G>
            );
          })}
        </Svg>
      ) : null}
      <View style={styles.trendLabels}>
        {trend.map((m) => (
          <Text
            key={m.month}
            variant="caption"
            color="textSecondary"
            align="center"
            style={styles.flex}>
            {formatDay(`${m.month}-01`, { month: 'short' })}
          </Text>
        ))}
      </View>
      <Text variant="caption" color="textSecondary" align="right">
        ■ {t('finance.expenses')} □ {t('finance.income')}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.lg },
  nav: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  figures: {
    flexDirection: 'row',
    gap: t.spacing.sm,
    paddingVertical: t.spacing.sm,
    borderTopWidth: t.borderWidth.hairline,
    borderBottomWidth: t.borderWidth.hairline,
    borderColor: t.colors.border,
  },
  figure: { flex: 1, gap: 2 },
  figureValue: { fontSize: t.typography.title.fontSize, lineHeight: t.typography.title.lineHeight },
  actions: { flexDirection: 'row', gap: t.spacing.sm, flexWrap: 'wrap' },
  section: { gap: t.spacing.xs },
  stack: {
    flexDirection: 'row',
    height: 10,
    borderRadius: t.radius.pill,
    overflow: 'hidden',
    backgroundColor: t.colors.surfaceAlt,
  },
  legend: { gap: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, minHeight: 28 },
  legendDot: { width: 10, height: 10, borderRadius: t.radius.pill },
  budget: {
    gap: t.spacing.xxs,
    paddingVertical: t.spacing.xs,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  trendLabels: { flexDirection: 'row', paddingTop: t.spacing.xxs },
  center: { alignSelf: 'center' },
}));
