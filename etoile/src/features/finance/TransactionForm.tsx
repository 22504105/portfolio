import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import {
  Button,
  Chip,
  DateField,
  SegmentedControl,
  Select,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Transaction } from '@/db/repositories';
import { useCategories } from '@/db/live';
import { localDay } from '@/domain/dates';
import { CURRENCY_CODES, parseAmount } from '@/domain/money';
import { toRRule, type Frequency } from '@/domain/recurrence';
import { FormRow, FormShell } from '@/features/quick-create/FormShell';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { PAYMENT_METHOD_VALUES } from '@/validation';

import { amountInputText, CategoryTile, useEnsureFinanceCategories, useMoney } from './shared';

type Kind = 'income' | 'expense';
type Repeat = 'none' | Extract<Frequency, 'weekly' | 'monthly' | 'yearly'>;
type Payment = (typeof PAYMENT_METHOD_VALUES)[number];

const fromDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Add / edit a transaction (SPEC §14.1, approved design 23-add-transaction): kind, amount in the
 * record's own currency (parsed by the money utility — never floats), category, date,
 * description, payment method and, for new records, a repeat that creates a recurring template.
 */
export function TransactionForm({
  kind: initialKind = 'expense',
  transaction,
}: {
  kind?: Kind;
  transaction?: Transaction;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const { defaultCurrency } = useMoney();
  useEnsureFinanceCategories();

  const [kind, setKind] = useState<Kind>(transaction?.kind ?? initialKind);
  const [currency, setCurrency] = useState(transaction?.currency ?? defaultCurrency);
  const [amount, setAmount] = useState(
    transaction ? amountInputText(transaction.amountMinor, transaction.currency) : '',
  );
  const [categoryId, setCategoryId] = useState<string | null>(transaction?.categoryId ?? null);
  const [date, setDate] = useState(transaction?.occurredOn ?? localDay(new Date()));
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [payment, setPayment] = useState<Payment | null>(
    (transaction?.paymentMethod as Payment | null) ?? null,
  );
  const [repeat, setRepeat] = useState<Repeat>('none');
  const [error, setError] = useState<string | null>(null);
  const categories = useCategories(kind) ?? [];

  const save = () => {
    const amountMinor = parseAmount(amount, currency);
    if (amountMinor === null) {
      setError(t('finance.amountInvalid'));
      return;
    }
    const input = {
      kind,
      amountMinor,
      currency,
      occurredOn: date,
      categoryId,
      description: description.trim() || null,
      paymentMethod: payment,
    };
    try {
      if (transaction) {
        repos.transactions.update(transaction.id, input);
        toast({ message: t('finance.saved') });
      } else if (repeat !== 'none') {
        const { occurredOn, ...template } = input;
        repos.recurring.create({
          ...template,
          startDate: occurredOn,
          rrule: toRRule({
            freq: repeat,
            interval: 1,
            byWeekday: [],
            byMonthDay: null,
            end: { type: 'never' },
          }),
        });
        repos.recurring.generateDue(localDay(new Date()));
        toast({ message: t('finance.savedRepeating') });
      } else {
        repos.transactions.create(input);
        toast({ message: t(kind === 'income' ? 'finance.incomeAdded' : 'finance.expenseAdded') });
      }
    } catch (e) {
      console.error('[transaction] save failed', e instanceof Error ? e.message : 'unknown');
      toast({ message: t('forms.saveError') });
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/progress');
  };

  return (
    <FormShell
      title={
        transaction
          ? t('finance.editTransaction')
          : t(kind === 'income' ? 'finance.newIncome' : 'finance.newExpense')
      }
      saveLabel={t(transaction ? 'forms.save' : 'forms.create')}
      onSave={save}
      testID="transaction-form">
      <SegmentedControl<Kind>
        segments={[
          { value: 'expense', label: t('finance.expense') },
          { value: 'income', label: t('finance.income') },
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setCategoryId(null);
        }}
        accessibilityLabel={t('finance.kind')}
        testID="transaction-kind"
      />
      <View style={styles.amountRow}>
        <TextInput
          value={amount}
          onChangeText={(v) => {
            setAmount(v.replace(/[^0-9.,\s]/g, ''));
            setError(null);
          }}
          placeholder="0"
          placeholderTextColor={theme.colors.textSecondary}
          keyboardType="decimal-pad"
          autoFocus={!transaction}
          accessibilityLabel={t('finance.amountIn', { currency })}
          style={styles.amount}
          testID="transaction-amount"
        />
        <View style={styles.currency}>
          <Select
            label=""
            value={currency}
            options={CURRENCY_CODES.map((c) => ({ value: c, label: c }))}
            onChange={setCurrency}
            testID="transaction-currency"
          />
        </View>
      </View>
      {error ? (
        <Text variant="caption" color="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <FormRow label={t('forms.task.category')} stacked>
        <View style={styles.grid}>
          {categories.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => setCategoryId(categoryId === c.id ? null : c.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: categoryId === c.id }}
              accessibilityLabel={c.name}
              testID={`transaction-category-${c.icon ?? c.id}`}
              style={styles.gridItem}>
              <CategoryTile icon={c.icon} selected={categoryId === c.id} size={44} />
              <Text
                variant="micro"
                numberOfLines={1}
                color={categoryId === c.id ? 'primary' : 'textSecondary'}>
                {c.name}
              </Text>
            </Pressable>
          ))}
        </View>
      </FormRow>

      <DateField
        label={t('finance.date')}
        value={fromDay(date)}
        onChange={(d) => setDate(localDay(d))}
        testID="transaction-date"
      />
      <TextField
        label={t('forms.task.description')}
        placeholder={t('finance.descriptionPlaceholder')}
        value={description}
        onChangeText={setDescription}
        maxLength={500}
        testID="transaction-description"
      />
      <FormRow label={t('finance.paymentMethod')} stacked>
        <View style={styles.chips}>
          {PAYMENT_METHOD_VALUES.map((m) => (
            <Chip
              key={m}
              label={t(`finance.payment.${m}`)}
              selected={payment === m}
              onPress={() => setPayment(payment === m ? null : m)}
              testID={`transaction-payment-${m}`}
            />
          ))}
        </View>
      </FormRow>
      {!transaction ? (
        <Select<Repeat>
          label={t('finance.repeat')}
          value={repeat}
          options={(['none', 'weekly', 'monthly', 'yearly'] as const).map((r) => ({
            value: r,
            label: t(`finance.repeatOptions.${r}`),
          }))}
          onChange={setRepeat}
          testID="transaction-repeat"
        />
      ) : null}
      {transaction ? (
        <Button
          label={t('finance.delete')}
          variant="destructive"
          onPress={() => {
            repos.transactions.remove(transaction.id);
            toast({
              message: t('finance.deleted'),
              onUndo: () => repos.transactions.restore(transaction.id),
            });
            if (router.canGoBack()) router.back();
          }}
          style={styles.center}
          testID="transaction-delete"
        />
      ) : null}
    </FormShell>
  );
}

const useStyles = makeStyles((t) => ({
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  amount: {
    flex: 1,
    fontFamily: t.typography.numeric.fontFamily,
    fontSize: t.typography.display.fontSize,
    color: t.colors.text,
    paddingVertical: t.spacing.xs,
  },
  currency: { width: 120 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.spacing.sm },
  gridItem: { width: '25%', alignItems: 'center', gap: 4, minHeight: t.touchTarget },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  center: { alignSelf: 'center' },
}));
