import type { Repositories } from '@/db/repositories';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '@/domain/finance';
import { t } from '@/i18n';

/**
 * Creates the default income and expense categories (SPEC §14.1) with localized names the first
 * time finance is used, if the user has none in that scope. Names stay editable afterwards.
 */
export function ensureFinanceCategories(repos: Repositories): void {
  const make = (scope: 'expense' | 'income', keys: readonly string[]) => {
    if (repos.categories.list(scope).length) return;
    keys.forEach((key, i) =>
      repos.categories.create({
        scope,
        name: t(`finance.categories.${key}` as 'finance.categories.food'),
        icon: key,
        isDefault: true,
        sortOrder: i,
      }),
    );
  };
  make('expense', DEFAULT_EXPENSE_CATEGORIES);
  make('income', DEFAULT_INCOME_CATEGORIES);
}
