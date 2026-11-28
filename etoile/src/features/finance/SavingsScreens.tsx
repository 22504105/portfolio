import { router } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  BottomSheet,
  Button,
  DateField,
  EmptyState,
  IconButton,
  ProgressBar,
  SectionHeader,
  Select,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { SavingsGoal } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import { localDay } from '@/domain/dates';
import { canWithdraw, savingsProgress } from '@/domain/finance';
import { CURRENCY_CODES, parseAmount } from '@/domain/money';
import { formatDay, longDate } from '@/features/calendar/dateFormat';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { amountInputText, useMoney } from './shared';

const fromDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Savings goals list (SPEC §14.4, approved design 24-savings). */
export function SavingsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const { format } = useMoney();
  const [adding, setAdding] = useState(false);
  const goals = useRepoQuery(
    ['savings_goals', 'savings_entries'],
    (r) =>
      r.savings.list().map((g) => ({
        goal: g,
        progress: savingsProgress(g.targetMinor, r.savings.entries(g.id)),
      })),
    [],
  );
  return (
    <Screen header={<TopBar title={t('finance.savings')} />} testID="screen-savings">
      {goals.length === 0 ? (
        <EmptyState title={t('finance.noSavingsTitle')} body={t('finance.noSavingsBody')} />
      ) : (
        goals.map(({ goal, progress }) => (
          <Pressable
            key={goal.id}
            onPress={() => router.push({ pathname: '/savings/[id]', params: { id: goal.id } })}
            accessibilityRole="button"
            testID={`savings-row-${goal.id}`}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View style={styles.head}>
              <Text variant="title" style={styles.flex} numberOfLines={1}>
                {goal.name}
              </Text>
              <Text variant="caption" color="textSecondary">
                {Math.round(progress.ratio * 100)}%
              </Text>
            </View>
            <ProgressBar value={progress.ratio} tone="sage" accessibilityLabel={goal.name} />
            <Text variant="caption" color="textSecondary">
              {format(progress.saved, goal.currency)} / {format(goal.targetMinor, goal.currency)}
              {goal.deadline
                ? ` · ${t('finance.by', { date: formatDay(goal.deadline, { day: 'numeric', month: 'short', year: 'numeric' }) })}`
                : ''}
            </Text>
          </Pressable>
        ))
      )}
      <Button
        label={t('finance.newSavingsGoal')}
        icon={<Plus size={theme.iconSize.sm} color={theme.colors.onPrimary} />}
        onPress={() => setAdding(true)}
        style={styles.start}
        testID="savings-new"
      />
      <Text variant="caption" color="textSecondary">
        {t('finance.savingsNotExpenses')}
      </Text>
      <BottomSheet
        open={adding}
        onClose={() => setAdding(false)}
        title={t('finance.newSavingsGoal')}>
        {adding ? <SavingsGoalForm onDone={() => setAdding(false)} /> : null}
      </BottomSheet>
    </Screen>
  );
}

/** Create / edit a savings goal: name, target in one currency, optional deadline and personal goal. */
function SavingsGoalForm({ goal, onDone }: { goal?: SavingsGoal; onDone: () => void }) {
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const { defaultCurrency } = useMoney();
  const personalGoals = useRepoQuery(['goals'], (r) => r.goals.list(), []);
  const [name, setName] = useState(goal?.name ?? '');
  const [currency, setCurrency] = useState(goal?.currency ?? defaultCurrency);
  const [target, setTarget] = useState(
    goal ? amountInputText(goal.targetMinor, goal.currency) : '',
  );
  const [deadline, setDeadline] = useState<string | null>(goal?.deadline ?? null);
  const [goalId, setGoalId] = useState(goal?.goalId ?? 'none');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const targetMinor = parseAmount(target, currency);
    if (!name.trim()) return setError(t('forms.required'));
    if (targetMinor === null) return setError(t('finance.amountInvalid'));
    const input = {
      name: name.trim(),
      targetMinor,
      currency,
      deadline,
      goalId: goalId === 'none' ? null : goalId,
    };
    if (goal) repos.savings.update(goal.id, input);
    else repos.savings.create(input);
    toast({ message: t(goal ? 'finance.saved' : 'finance.savingsCreated') });
    onDone();
  };

  return (
    <View style={styles.sheet}>
      <TextField
        label={t('finance.savingsName')}
        value={name}
        onChangeText={setName}
        maxLength={200}
        testID="savings-name"
      />
      <View style={styles.inline}>
        <View style={styles.flex}>
          <TextField
            label={t('finance.target')}
            value={target}
            onChangeText={(v) => setTarget(v.replace(/[^0-9.,\s]/g, ''))}
            keyboardType="decimal-pad"
            testID="savings-target"
          />
        </View>
        <View style={styles.currency}>
          <Select
            label=""
            value={currency}
            options={CURRENCY_CODES.map((c) => ({ value: c, label: c }))}
            onChange={setCurrency}
            disabled={!!goal}
          />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.flex}>
          <DateField
            label={t('finance.deadline')}
            value={deadline ? fromDay(deadline) : null}
            onChange={(d) => setDeadline(localDay(d))}
          />
        </View>
        {deadline ? (
          <Button label={t('common.clear')} variant="quiet" onPress={() => setDeadline(null)} />
        ) : null}
      </View>
      <Select
        label={t('finance.linkedGoal')}
        value={goalId}
        options={[
          { value: 'none', label: t('finance.noLinkedGoal') },
          ...personalGoals.map((g) => ({ value: g.id, label: g.name })),
        ]}
        onChange={setGoalId}
      />
      {error ? (
        <Text variant="caption" color="error">
          {error}
        </Text>
      ) : null}
      <Button
        label={t(goal ? 'forms.save' : 'forms.create')}
        onPress={save}
        fullWidth
        testID="savings-save"
      />
    </View>
  );
}

/**
 * Savings goal details (approved design 24-savings-details): saved of target, what is left,
 * history of contributions and withdrawals, Add money / Withdraw, edit and delete with Undo.
 */
export function SavingsGoalScreen({ id }: { id: string }) {
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const { format } = useMoney();
  const [entry, setEntry] = useState<'contribution' | 'withdrawal' | null>(null);
  const [editing, setEditing] = useState(false);
  const data = useRepoQuery(
    ['savings_goals', 'savings_entries', 'goals'],
    (r) => {
      const goal = r.savings.get(id);
      if (!goal) return null;
      const entries = r.savings.entries(id);
      return {
        goal,
        entries,
        progress: savingsProgress(goal.targetMinor, entries),
        linked: goal.goalId ? r.goals.get(goal.goalId) : undefined,
      };
    },
    [id],
  );
  if (!data) {
    return (
      <Screen header={<TopBar />} testID="screen-savings-goal">
        <EmptyState title={t('finance.savingsMissing')} />
      </Screen>
    );
  }
  const { goal, entries, progress, linked } = data;
  return (
    <Screen
      header={
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <TopBar title={t('finance.savings')} />
          </View>
          <Button
            label={t('events.edit')}
            variant="ghost"
            onPress={() => setEditing(true)}
            testID="savings-edit"
          />
        </View>
      }
      testID="screen-savings-goal">
      <View style={styles.headBlock}>
        {linked ? (
          <Text variant="eyebrow" color="textSecondary">
            {t('finance.linkedTo', { name: linked.name })}
          </Text>
        ) : null}
        <Text variant="headline" accessibilityRole="header">
          {goal.name}
        </Text>
        <Text variant="title">
          {format(progress.saved, goal.currency)}{' '}
          <Text variant="label" color="textSecondary">
            {t('finance.ofTarget', { target: format(goal.targetMinor, goal.currency) })}
          </Text>
        </Text>
        <ProgressBar
          value={progress.ratio}
          tone="sage"
          accessibilityLabel={`${Math.round(progress.ratio * 100)}%`}
        />
        <Text variant="label" color="textSecondary">
          {progress.toGo > 0
            ? t('finance.toGo', { amount: format(progress.toGo, goal.currency) })
            : t('finance.reached')}
          {goal.deadline ? ` · ${t('finance.by', { date: longDate(goal.deadline) })}` : ''}
        </Text>
      </View>
      <View style={styles.inline}>
        <Button
          label={t('finance.addMoney')}
          onPress={() => setEntry('contribution')}
          testID="savings-add"
        />
        <Button
          label={t('finance.withdraw')}
          variant="secondary"
          onPress={() => setEntry('withdrawal')}
          disabled={progress.saved === 0}
          testID="savings-withdraw"
        />
      </View>
      <View style={styles.section}>
        <SectionHeader title={t('progress.history')} />
        {entries.length === 0 ? (
          <Text variant="label" color="textSecondary">
            {t('finance.noEntries')}
          </Text>
        ) : (
          entries.map((e) => (
            <View key={e.id} style={styles.entry}>
              <View style={styles.flex}>
                <Text variant="numeric" color={e.kind === 'contribution' ? 'sageDeep' : 'text'}>
                  {format(
                    e.kind === 'contribution' ? e.amountMinor : -e.amountMinor,
                    goal.currency,
                    { sign: 'always' },
                  )}
                </Text>
                <Text variant="caption" color="textSecondary">
                  {formatDay(e.occurredOn, { day: 'numeric', month: 'short' })} ·{' '}
                  {t(`finance.${e.kind}`)}
                  {e.note ? ` · ${e.note}` : ''}
                </Text>
              </View>
              <IconButton
                icon={X}
                accessibilityLabel={t('finance.deleteEntry')}
                onPress={() => {
                  repos.savings.removeEntry(e.id);
                  toast({
                    message: t('finance.entryDeleted'),
                    onUndo: () => repos.savings.restoreEntry(e.id),
                  });
                }}
              />
            </View>
          ))
        )}
        <Text variant="caption" color="textSecondary">
          {t('finance.savingsNotExpenses')}
        </Text>
      </View>
      <Button
        label={t('finance.deleteSavings')}
        variant="destructive"
        onPress={() => {
          repos.savings.remove(id);
          toast({ message: t('finance.savingsDeleted'), onUndo: () => repos.savings.restore(id) });
          if (router.canGoBack()) router.back();
        }}
        style={styles.center}
        testID="savings-delete"
      />
      <BottomSheet
        open={entry !== null}
        onClose={() => setEntry(null)}
        title={entry === 'withdrawal' ? t('finance.withdraw') : t('finance.addMoney')}>
        {entry ? (
          <EntryForm goal={goal} kind={entry} entries={entries} onDone={() => setEntry(null)} />
        ) : null}
      </BottomSheet>
      <BottomSheet
        open={editing}
        onClose={() => setEditing(false)}
        title={t('finance.editSavingsGoal')}>
        {editing ? <SavingsGoalForm goal={goal} onDone={() => setEditing(false)} /> : null}
      </BottomSheet>
    </Screen>
  );
}

function EntryForm({
  goal,
  kind,
  entries,
  onDone,
}: {
  goal: SavingsGoal;
  kind: 'contribution' | 'withdrawal';
  entries: { kind: 'contribution' | 'withdrawal'; amountMinor: number }[];
  onDone: () => void;
}) {
  const styles = useStyles();
  const repos = useRepositories();
  const { format } = useMoney();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(localDay(new Date()));
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const amountMinor = parseAmount(amount, goal.currency);
    if (amountMinor === null) return setError(t('finance.amountInvalid'));
    if (kind === 'withdrawal' && !canWithdraw(entries, amountMinor)) {
      return setError(
        t('finance.withdrawTooMuch', {
          amount: format(savingsProgress(goal.targetMinor, entries).saved, goal.currency),
        }),
      );
    }
    repos.savings.addEntry({
      savingsGoalId: goal.id,
      kind,
      amountMinor,
      occurredOn: date,
      note: note.trim() || null,
    });
    onDone();
  };
  return (
    <View style={styles.sheet}>
      <TextField
        label={t('finance.amountIn', { currency: goal.currency })}
        value={amount}
        onChangeText={(v) => {
          setAmount(v.replace(/[^0-9.,\s]/g, ''));
          setError(null);
        }}
        keyboardType="decimal-pad"
        autoFocus
        error={error ?? undefined}
        testID="entry-amount"
      />
      <DateField
        label={t('finance.date')}
        value={fromDay(date)}
        onChange={(d) => setDate(localDay(d))}
      />
      <TextField label={t('finance.note')} value={note} onChangeText={setNote} maxLength={500} />
      <Button label={t('forms.save')} onPress={save} fullWidth testID="entry-save" />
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
  pressed: { backgroundColor: t.colors.surfaceAlt },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headBlock: { gap: t.spacing.xxs },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  center: { alignSelf: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  currency: { width: 120 },
  section: { gap: t.spacing.xs },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  sheet: { gap: t.spacing.sm, paddingBottom: t.spacing.md },
}));
