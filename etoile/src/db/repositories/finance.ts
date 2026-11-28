import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  or,
  sql,
  type AnyColumn,
} from 'drizzle-orm';

import type { Day } from '@/domain/dates';
import { canWithdraw, dueOccurrences } from '@/domain/finance';
import {
  budgetInputSchema,
  recurringInputSchema,
  savingsEntryInputSchema,
  savingsGoalInputSchema,
  transactionInputSchema,
  transactionPatchSchema,
  type BudgetInput,
  type RecurringInput,
  type SavingsEntryInput,
  type SavingsGoalInput,
  type TransactionInput,
} from '@/validation';

import {
  budgets,
  categories,
  goals,
  recurringTransactions,
  savingsEntries,
  savingsGoals,
  transactions,
} from '../schema';
import {
  getSynced,
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
} from './base';

export type Transaction = typeof transactions.$inferSelect;
export type RecurringTransaction = typeof recurringTransactions.$inferSelect;
export type Budget = typeof budgets.$inferSelect;
export type SavingsGoal = typeof savingsGoals.$inferSelect;
export type SavingsEntry = typeof savingsEntries.$inferSelect;

export type TransactionFilter = {
  from?: Day;
  to?: Day;
  kind?: 'income' | 'expense';
  categoryId?: string;
  currency?: string;
  /** Matches the description or the category name, case-insensitively for ASCII (SQLite LIKE). */
  search?: string;
};

/** Transactions (SPEC §14.1): income and expenses, a currency per record, filters and search. */
export function createTransactionsRepo(ctx: RepoContext) {
  return {
    get(id: string) {
      return getSynced<Transaction>(ctx, transactions, id);
    },
    create(input: TransactionInput): Transaction {
      return insertSynced<Transaction>(ctx, transactions, transactionInputSchema.parse(input));
    },
    update(id: string, patch: Partial<TransactionInput>) {
      return updateSynced<Transaction>(ctx, transactions, id, transactionPatchSchema.parse(patch));
    },
    remove(id: string) {
      return softDeleteSynced(ctx, transactions, id);
    },
    restore(id: string) {
      return restoreSynced<Transaction>(ctx, transactions, id);
    },
    /** Newest first. */
    list(filter: TransactionFilter = {}, limit = 500): Transaction[] {
      const conditions = [liveRows(ctx, transactions)];
      if (filter.from) conditions.push(gte(transactions.occurredOn, filter.from));
      if (filter.to) conditions.push(lte(transactions.occurredOn, filter.to));
      if (filter.kind) conditions.push(eq(transactions.kind, filter.kind));
      if (filter.categoryId) conditions.push(eq(transactions.categoryId, filter.categoryId));
      if (filter.currency) conditions.push(eq(transactions.currency, filter.currency));
      const q = filter.search?.trim();
      if (q) {
        const pattern = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
        const matchingCategories = ctx.db
          .select({ id: categories.id })
          .from(categories)
          .where(and(liveRows(ctx, categories), sqlLike(categories.name, pattern)))
          .all()
          .map((c) => c.id);
        conditions.push(
          matchingCategories.length
            ? or(
                sqlLike(transactions.description, pattern),
                inArray(transactions.categoryId, matchingCategories),
              )!
            : sqlLike(transactions.description, pattern),
        );
      }
      return ctx.db
        .select()
        .from(transactions)
        .where(and(...conditions))
        .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt))
        .limit(limit)
        .all() as Transaction[];
    },
    /** Currencies that have at least one transaction. */
    currencies(): string[] {
      return ctx.db
        .selectDistinct({ currency: transactions.currency })
        .from(transactions)
        .where(liveRows(ctx, transactions))
        .all()
        .map((r) => r.currency);
    },
  };
}

/** LIKE with `\` as the escape character, so typed `%` and `_` match literally. */
function sqlLike(column: AnyColumn, pattern: string) {
  return sql`${column} LIKE ${pattern} ESCAPE '\\'`;
}

/**
 * Recurring transactions (SPEC §14.1): a template with an RRULE. `generateDue` inserts the
 * occurrences due up to today that were never generated — including ones the user deleted, which
 * stay deleted — so running it on every app open is idempotent.
 */
export function createRecurringRepo(ctx: RepoContext) {
  const repo = {
    get(id: string) {
      return getSynced<RecurringTransaction>(ctx, recurringTransactions, id);
    },
    create(input: RecurringInput): RecurringTransaction {
      return insertSynced<RecurringTransaction>(
        ctx,
        recurringTransactions,
        recurringInputSchema.parse(input),
      );
    },
    /** Stops future occurrences; already generated transactions stay. */
    stop(id: string) {
      return updateSynced<RecurringTransaction>(ctx, recurringTransactions, id, { active: false });
    },
    listActive(): RecurringTransaction[] {
      return ctx.db
        .select()
        .from(recurringTransactions)
        .where(and(liveRows(ctx, recurringTransactions), eq(recurringTransactions.active, true)))
        .orderBy(asc(recurringTransactions.startDate))
        .all() as RecurringTransaction[];
    },
    /** Generates due occurrences for every active template; returns how many were inserted. */
    generateDue(today: Day): number {
      let inserted = 0;
      for (const template of repo.listActive()) {
        const existing = new Set(
          ctx.db
            .select({ day: transactions.occurrenceDate })
            .from(transactions)
            .where(
              and(
                eq(transactions.userId, ctx.userId),
                eq(transactions.recurringId, template.id),
                isNotNull(transactions.occurrenceDate),
              ),
            )
            .all()
            .map((r) => r.day as Day),
        );
        for (const day of dueOccurrences(template, today, existing)) {
          try {
            insertSynced(ctx, transactions, {
              kind: template.kind,
              amountMinor: template.amountMinor,
              currency: template.currency,
              occurredOn: day,
              categoryId: template.categoryId,
              description: template.description,
              paymentMethod: template.paymentMethod,
              recurringId: template.id,
              occurrenceDate: day,
            });
            inserted++;
          } catch {
            // The unique (recurring_id, occurrence_date) index already has it: nothing to do.
          }
        }
      }
      return inserted;
    },
  };
  return repo;
}

/** Monthly budgets (SPEC §14.3): overall or per category, exactly one currency. */
export function createBudgetsRepo(ctx: RepoContext) {
  return {
    get(id: string) {
      return getSynced<Budget>(ctx, budgets, id);
    },
    create(input: BudgetInput): Budget {
      return insertSynced<Budget>(ctx, budgets, budgetInputSchema.parse(input));
    },
    update(id: string, patch: Partial<BudgetInput>) {
      return updateSynced<Budget>(ctx, budgets, id, budgetInputSchema.partial().parse(patch));
    },
    remove(id: string) {
      return softDeleteSynced(ctx, budgets, id);
    },
    restore(id: string) {
      return restoreSynced<Budget>(ctx, budgets, id);
    },
    /** Active budgets that apply to `month` (YYYY-MM): overall first, then by creation. */
    listFor(month: string): Budget[] {
      const rows = ctx.db
        .select()
        .from(budgets)
        .where(
          and(
            liveRows(ctx, budgets),
            eq(budgets.active, true),
            lte(budgets.startMonth, month.slice(0, 7)),
          ),
        )
        .orderBy(asc(budgets.createdAt))
        .all() as Budget[];
      return [...rows.filter((b) => b.categoryId === null), ...rows.filter((b) => b.categoryId)];
    },
  };
}

/**
 * Savings goals (SPEC §14.4) with contributions and withdrawals as their own records — never
 * transactions, so they never count as income or expenses. A savings goal can be linked to a
 * personal goal; the link is kept on both sides (goals.savings_goal_id ↔ savings_goals.goal_id).
 */
export function createSavingsRepo(ctx: RepoContext) {
  const setGoalLink = (savingsId: string, goalId: string | null, previous: string | null) => {
    if (previous && previous !== goalId)
      updateSynced(ctx, goals, previous, { savingsGoalId: null });
    if (goalId) updateSynced(ctx, goals, goalId, { savingsGoalId: savingsId });
  };
  const repo = {
    get(id: string) {
      return getSynced<SavingsGoal>(ctx, savingsGoals, id);
    },
    create(input: SavingsGoalInput): SavingsGoal {
      const data = savingsGoalInputSchema.parse(input);
      const row = insertSynced<SavingsGoal>(ctx, savingsGoals, data);
      setGoalLink(row.id, data.goalId ?? null, null);
      return row;
    },
    update(id: string, patch: Partial<SavingsGoalInput>) {
      const before = repo.get(id);
      const data = savingsGoalInputSchema.partial().parse(patch);
      const row = updateSynced<SavingsGoal>(ctx, savingsGoals, id, data);
      if (row && 'goalId' in data) setGoalLink(id, data.goalId ?? null, before?.goalId ?? null);
      return row;
    },
    remove(id: string) {
      const before = repo.get(id);
      const ok = softDeleteSynced(ctx, savingsGoals, id);
      if (ok && before?.goalId) updateSynced(ctx, goals, before.goalId, { savingsGoalId: null });
      return ok;
    },
    restore(id: string) {
      const row = restoreSynced<SavingsGoal>(ctx, savingsGoals, id);
      if (row?.goalId) updateSynced(ctx, goals, row.goalId, { savingsGoalId: id });
      return row;
    },
    list(): SavingsGoal[] {
      return ctx.db
        .select()
        .from(savingsGoals)
        .where(liveRows(ctx, savingsGoals))
        .orderBy(asc(savingsGoals.createdAt))
        .all() as SavingsGoal[];
    },
    entries(savingsGoalId: string): SavingsEntry[] {
      return ctx.db
        .select()
        .from(savingsEntries)
        .where(and(liveRows(ctx, savingsEntries), eq(savingsEntries.savingsGoalId, savingsGoalId)))
        .orderBy(desc(savingsEntries.occurredOn), desc(savingsEntries.createdAt))
        .all() as SavingsEntry[];
    },
    /** Adds a contribution or withdrawal; a withdrawal larger than the saved amount is refused. */
    addEntry(input: SavingsEntryInput): SavingsEntry {
      const data = savingsEntryInputSchema.parse(input);
      if (
        data.kind === 'withdrawal' &&
        !canWithdraw(repo.entries(data.savingsGoalId), data.amountMinor)
      ) {
        throw new Error('Withdrawal exceeds the saved amount');
      }
      return insertSynced<SavingsEntry>(ctx, savingsEntries, data);
    },
    removeEntry(id: string) {
      return softDeleteSynced(ctx, savingsEntries, id);
    },
    restoreEntry(id: string) {
      return restoreSynced<SavingsEntry>(ctx, savingsEntries, id);
    },
  };
  return repo;
}
