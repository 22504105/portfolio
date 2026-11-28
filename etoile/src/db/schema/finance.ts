import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { day, flag, minor, syncColumns } from './common';
import { categories } from './core';

export const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'other'] as const;

export const recurringTransactions = sqliteTable(
  'recurring_transactions',
  {
    ...syncColumns,
    kind: text('kind', { enum: ['income', 'expense'] }).notNull(),
    amountMinor: minor('amount_minor').notNull(),
    currency: text('currency').notNull(),
    categoryId: text('category_id').references(() => categories.id),
    description: text('description'),
    paymentMethod: text('payment_method', { enum: PAYMENT_METHODS }),
    rrule: text('rrule').notNull(),
    startDate: day('start_date').notNull(),
    active: flag('active').notNull().default(true),
  },
  (t) => [index('recurring_transactions_user_idx').on(t.userId, t.active)],
);

export const transactions = sqliteTable(
  'transactions',
  {
    ...syncColumns,
    kind: text('kind', { enum: ['income', 'expense'] }).notNull(),
    /** Positive integer minor units; the sign comes from `kind` (SPEC §5.6). */
    amountMinor: minor('amount_minor').notNull(),
    currency: text('currency').notNull(),
    occurredOn: day('occurred_on').notNull(),
    categoryId: text('category_id').references(() => categories.id),
    description: text('description'),
    paymentMethod: text('payment_method', { enum: PAYMENT_METHODS }),
    recurringId: text('recurring_id').references(() => recurringTransactions.id),
    occurrenceDate: day('occurrence_date'),
  },
  (t) => [
    index('transactions_user_occurred_idx').on(t.userId, t.occurredOn),
    index('transactions_user_updated_idx').on(t.userId, t.updatedAt),
    // Prevents duplicate generation of a recurring occurrence (SPEC §14.1).
    uniqueIndex('transactions_recurring_occurrence_uq').on(t.recurringId, t.occurrenceDate),
  ],
);

export const budgets = sqliteTable(
  'budgets',
  {
    ...syncColumns,
    /** Null = overall budget. */
    categoryId: text('category_id').references(() => categories.id),
    amountMinor: minor('amount_minor').notNull(),
    currency: text('currency').notNull(),
    /** `YYYY-MM`. */
    startMonth: text('start_month').notNull(),
    active: flag('active').notNull().default(true),
  },
  (t) => [index('budgets_user_idx').on(t.userId, t.active)],
);

export const savingsGoals = sqliteTable(
  'savings_goals',
  {
    ...syncColumns,
    name: text('name').notNull(),
    targetMinor: minor('target_minor').notNull(),
    currency: text('currency').notNull(),
    deadline: day('deadline'),
    /** Optional link to a personal goal (goals.savings_goal_id points back). */
    goalId: text('goal_id'),
  },
  (t) => [index('savings_goals_user_idx').on(t.userId)],
);

export const savingsEntries = sqliteTable(
  'savings_entries',
  {
    ...syncColumns,
    savingsGoalId: text('savings_goal_id')
      .notNull()
      .references(() => savingsGoals.id),
    kind: text('kind', { enum: ['contribution', 'withdrawal'] }).notNull(),
    amountMinor: minor('amount_minor').notNull(),
    occurredOn: day('occurred_on').notNull(),
    note: text('note'),
  },
  (t) => [index('savings_entries_goal_idx').on(t.savingsGoalId)],
);
