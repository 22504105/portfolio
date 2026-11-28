import { addMonths } from './calendar';
import { addDays, type Day } from './dates';
import { occurrenceDays, parseRRule } from './recurrence';

/**
 * Finance aggregates (SPEC §5.6, §14). Pure functions over plain rows; every total is grouped by
 * currency (no conversion in v1) and savings moves never count as income or expenses.
 */
export type TxLike = {
  kind: 'income' | 'expense';
  amountMinor: number;
  currency: string;
  occurredOn: Day;
  categoryId: string | null;
};

export type CurrencyTotals = { currency: string; income: number; expense: number; net: number };

/** Income, expenses and "Net this month" (income − expenses) per currency, sorted by code. */
export function totalsByCurrency(rows: readonly TxLike[]): CurrencyTotals[] {
  const map = new Map<string, CurrencyTotals>();
  for (const r of rows) {
    const t = map.get(r.currency) ?? { currency: r.currency, income: 0, expense: 0, net: 0 };
    if (r.kind === 'income') t.income += r.amountMinor;
    else t.expense += r.amountMinor;
    t.net = t.income - t.expense;
    map.set(r.currency, t);
  }
  return [...map.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

/** The currencies present in the rows, the preferred one first (the dashboard's display choice). */
export function currenciesInUse(
  rows: readonly { currency: string }[],
  preferred: string,
): string[] {
  const set = new Set(rows.map((r) => r.currency));
  if (!set.size) return [preferred];
  const others = [...set].filter((c) => c !== preferred).sort();
  return set.has(preferred) ? [preferred, ...others] : others;
}

/** Expenses in one currency by category, largest first; `share` is of the currency's expenses. */
export function spendingByCategory(
  rows: readonly TxLike[],
  currency: string,
): { categoryId: string | null; amount: number; share: number }[] {
  const map = new Map<string | null, number>();
  let total = 0;
  for (const r of rows) {
    if (r.kind !== 'expense' || r.currency !== currency) continue;
    map.set(r.categoryId, (map.get(r.categoryId) ?? 0) + r.amountMinor);
    total += r.amountMinor;
  }
  return [...map.entries()]
    .map(([categoryId, amount]) => ({ categoryId, amount, share: total ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

/** Income and expenses per month for the `months` months ending with `month`, in one currency. */
export function monthlyTrend(
  rows: readonly TxLike[],
  currency: string,
  month: Day,
  months: number,
): { month: string; income: number; expense: number }[] {
  const keys = Array.from({ length: months }, (_, i) =>
    addMonths(`${month.slice(0, 7)}-01`, i - months + 1).slice(0, 7),
  );
  const out = keys.map((m) => ({ month: m, income: 0, expense: 0 }));
  const index = new Map(keys.map((k, i) => [k, i]));
  for (const r of rows) {
    if (r.currency !== currency) continue;
    const i = index.get(r.occurredOn.slice(0, 7));
    if (i === undefined) continue;
    if (r.kind === 'income') out[i].income += r.amountMinor;
    else out[i].expense += r.amountMinor;
  }
  return out;
}

/** First and last day of the month containing `day`. */
export function monthRange(day: Day): { from: Day; to: Day } {
  const from = `${day.slice(0, 7)}-01`;
  return { from, to: addDays(addMonths(from, 1), -1) };
}

export type BudgetLike = { categoryId: string | null; amountMinor: number; currency: string };
export type BudgetStatus = {
  spent: number;
  remaining: number;
  ratio: number;
  /** ok < 80 % · near ≥ 80 % · over > 100 % (the alert thresholds of SPEC §14.3). */
  state: 'ok' | 'near' | 'over';
};

/**
 * Spent / remaining for a monthly budget: only expenses in the budget's currency (and category,
 * unless it is the overall budget) inside `month`. `remaining` goes negative when over.
 */
export function budgetStatus(
  budget: BudgetLike,
  rows: readonly TxLike[],
  month: Day,
): BudgetStatus {
  const key = month.slice(0, 7);
  let spent = 0;
  for (const r of rows) {
    if (r.kind !== 'expense' || r.currency !== budget.currency) continue;
    if (r.occurredOn.slice(0, 7) !== key) continue;
    if (budget.categoryId !== null && r.categoryId !== budget.categoryId) continue;
    spent += r.amountMinor;
  }
  const ratio = budget.amountMinor > 0 ? spent / budget.amountMinor : 0;
  return {
    spent,
    remaining: budget.amountMinor - spent,
    ratio,
    state: ratio > 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok',
  };
}

export type SavingsEntryLike = { kind: 'contribution' | 'withdrawal'; amountMinor: number };

/** Saved amount = contributions − withdrawals (never below zero for display). */
export function savedAmount(entries: readonly SavingsEntryLike[]): number {
  const total = entries.reduce(
    (sum, e) => sum + (e.kind === 'contribution' ? e.amountMinor : -e.amountMinor),
    0,
  );
  return Math.max(0, total);
}

/** Progress of a savings goal, 0..1, and what is still to go. */
export function savingsProgress(
  targetMinor: number,
  entries: readonly SavingsEntryLike[],
): { saved: number; ratio: number; toGo: number } {
  const saved = savedAmount(entries);
  return {
    saved,
    ratio: targetMinor > 0 ? Math.min(1, saved / targetMinor) : 0,
    toGo: Math.max(0, targetMinor - saved),
  };
}

/** A withdrawal may not take more than is saved. */
export function canWithdraw(entries: readonly SavingsEntryLike[], amountMinor: number): boolean {
  return amountMinor > 0 && amountMinor <= savedAmount(entries);
}

/**
 * Occurrence dates of a recurring transaction that are due (on or before `today`) and not yet
 * generated. Generation is idempotent: `existing` holds the occurrence dates already stored, and
 * the database's unique (recurring_id, occurrence_date) index is the last guard (SPEC §14.1).
 * `limit` caps a long-untouched template so opening the app never inserts thousands of rows.
 */
export function dueOccurrences(
  template: { rrule: string; startDate: Day },
  today: Day,
  existing: ReadonlySet<Day>,
  limit = 400,
): Day[] {
  const spec = parseRRule(template.rrule);
  if (!spec) return [];
  const out: Day[] = [];
  for (const day of occurrenceDays(spec, template.startDate)) {
    if (day > today) break;
    if (!existing.has(day)) out.push(day);
    if (out.length >= limit) break;
  }
  return out;
}

/** Default categories (SPEC §14.1), created with localized names on first use; `icon` = key. */
export const DEFAULT_EXPENSE_CATEGORIES = [
  'food',
  'transport',
  'education',
  'shopping',
  'fashion',
  'entertainment',
  'housing',
  'health',
  'subscriptions',
  'travel',
  'other',
] as const;
export const DEFAULT_INCOME_CATEGORIES = [
  'salary',
  'freelance',
  'scholarship',
  'gifts',
  'other',
] as const;
