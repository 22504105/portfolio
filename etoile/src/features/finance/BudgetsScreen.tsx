import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  BottomSheet,
  Button,
  EmptyState,
  IconButton,
  ProgressBar,
  Select,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { useCategories } from '@/db/live';
import { useRepoQuery } from '@/db/useRepoQuery';
import { diffDays, localDay } from '@/domain/dates';
import { budgetStatus, monthRange } from '@/domain/finance';
import { CURRENCY_CODES, parseAmount } from '@/domain/money';
import { formatDay } from '@/features/calendar/dateFormat';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { useEnsureFinanceCategories, useFinanceCategories, useMoney } from './shared';

/**
 * Budgets (SPEC §14.3, approved design 24-budgets): this month's overall and per-category budgets,
 * each in exactly one currency, with spent / left and a calm "close to limit" / "over by" note.
 * The 80 % / 100 % notifications come from the notification planner (SPEC §16).
 */
export function BudgetsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const { format } = useMoney();
  const categories = useFinanceCategories();
  useEnsureFinanceCategories();
  const today = localDay(new Date());
  const range = monthRange(today);
  const [adding, setAdding] = useState(false);
  const data = useRepoQuery(
    ['budgets', 'transactions'],
    (r) => ({
      budgets: r.budgets.listFor(today.slice(0, 7)),
      rows: r.transactions.list({ ...range, kind: 'expense' }, 5000),
    }),
    [today],
  );
  const daysLeft = diffDays(today, range.to);

  return (
    <Screen header={<TopBar title={t('finance.budgets')} />} testID="screen-budgets">
      <Text variant="label" color="textSecondary">
        {formatDay(range.from, { month: 'long', year: 'numeric' })} ·{' '}
        {t('finance.daysToGo', { count: daysLeft + 1 })}
      </Text>
      {data.budgets.length === 0 ? (
        <EmptyState title={t('finance.noBudgetsTitle')} body={t('finance.noBudgetsBody')} />
      ) : (
        data.budgets.map((b) => {
          const status = budgetStatus(b, data.rows, today);
          const name = b.categoryId
            ? (categories.get(b.categoryId)?.name ?? '—')
            : t('finance.overallBudget');
          return (
            <View key={b.id} style={styles.row} testID={`budget-${b.id}`}>
              <View style={styles.head}>
                <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
                  {name}
                </Text>
                <Text variant="label" color="textSecondary">
                  {t('finance.spentOf', {
                    spent: format(status.spent, b.currency),
                    total: format(b.amountMinor, b.currency),
                  })}
                </Text>
                <IconButton
                  icon={X}
                  accessibilityLabel={t('finance.deleteBudget', { name })}
                  onPress={() => {
                    repos.budgets.remove(b.id);
                    toast({
                      message: t('finance.budgetDeleted'),
                      onUndo: () => repos.budgets.restore(b.id),
                    });
                  }}
                />
              </View>
              <ProgressBar
                value={Math.min(1, status.ratio)}
                tone={status.state === 'ok' ? 'sage' : 'rosewood'}
                accessibilityLabel={name}
              />
              <Text variant="caption" color={status.state === 'over' ? 'error' : 'textSecondary'}>
                {t(`finance.budgetState.${status.state}`, {
                  amount: format(Math.abs(status.remaining), b.currency),
                })}
              </Text>
            </View>
          );
        })
      )}
      <Button
        label={t('finance.newBudget')}
        icon={<Plus size={theme.iconSize.sm} color={theme.colors.onPrimary} />}
        onPress={() => setAdding(true)}
        style={styles.start}
        testID="budget-new"
      />
      <Text variant="caption" color="textSecondary">
        {t('finance.budgetAlertsLater')}
      </Text>
      <BottomSheet open={adding} onClose={() => setAdding(false)} title={t('finance.newBudget')}>
        {adding ? <BudgetForm onDone={() => setAdding(false)} /> : null}
      </BottomSheet>
    </Screen>
  );
}

function BudgetForm({ onDone }: { onDone: () => void }) {
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const { defaultCurrency } = useMoney();
  const expense = useCategories('expense') ?? [];
  const [categoryId, setCategoryId] = useState('overall');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState(false);

  const save = () => {
    const amountMinor = parseAmount(amount, currency);
    if (amountMinor === null) {
      setError(true);
      return;
    }
    repos.budgets.create({
      categoryId: categoryId === 'overall' ? null : categoryId,
      amountMinor,
      currency,
      startMonth: localDay(new Date()).slice(0, 7),
    });
    toast({ message: t('finance.budgetCreated') });
    onDone();
  };

  return (
    <View style={styles.sheet}>
      <Select
        label={t('forms.task.category')}
        value={categoryId}
        options={[
          { value: 'overall', label: t('finance.overallBudget') },
          ...expense.map((c) => ({ value: c.id, label: c.name })),
        ]}
        onChange={setCategoryId}
        testID="budget-category"
      />
      <TextField
        label={t('finance.monthlyLimit')}
        value={amount}
        onChangeText={(v) => {
          setAmount(v.replace(/[^0-9.,\s]/g, ''));
          setError(false);
        }}
        keyboardType="decimal-pad"
        error={error ? t('finance.amountInvalid') : undefined}
        testID="budget-amount"
      />
      <Select
        label={t('finance.currency')}
        value={currency}
        options={CURRENCY_CODES.map((c) => ({ value: c, label: c }))}
        onChange={setCurrency}
      />
      <Button label={t('forms.create')} onPress={save} fullWidth testID="budget-save" />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    gap: t.spacing.xxs,
    paddingVertical: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  sheet: { gap: t.spacing.sm, paddingBottom: t.spacing.md },
}));
