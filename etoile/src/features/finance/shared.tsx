import {
  Award,
  Briefcase,
  Bus,
  Clapperboard,
  Ellipsis,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Palette,
  Plane,
  RefreshCw,
  Shirt,
  ShoppingBag,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';
import { createElement, useCallback, useEffect } from 'react';
import { View } from 'react-native';

import type { Category } from '@/db/repositories';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import { useCategories } from '@/db/live';
import { formatMoney, HIDDEN_AMOUNT, toDecimalString } from '@/domain/money';
import { currentLocale, t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { ensureFinanceCategories } from './categories';

const ICONS: Record<string, LucideIcon> = {
  food: Utensils,
  transport: Bus,
  education: GraduationCap,
  shopping: ShoppingBag,
  fashion: Shirt,
  entertainment: Clapperboard,
  housing: House,
  health: HeartPulse,
  subscriptions: RefreshCw,
  travel: Plane,
  other: Ellipsis,
  salary: Briefcase,
  freelance: Palette,
  scholarship: Award,
  gifts: Gift,
};

/** Icon for a finance category; custom categories without a known icon get the neutral "…". */
export function categoryIcon(icon: string | null | undefined): LucideIcon {
  return (icon && ICONS[icon]) || Ellipsis;
}

export function useEnsureFinanceCategories(): void {
  const repos = useRepositories();
  useEffect(() => ensureFinanceCategories(repos), [repos]);
}

/** Finance categories of both scopes by id (names and icons for lists). */
export function useFinanceCategories(): Map<string, Category> {
  const expense = useCategories('expense') ?? [];
  const income = useCategories('income') ?? [];
  return new Map([...expense, ...income].map((c) => [c.id, c]));
}

/**
 * Money formatter bound to the UI locale and the "hide amounts" preference (SPEC §10, §18): with
 * hide on, every amount reads "•••" until the user reveals it.
 */
export function useMoney(): {
  format: (
    minor: number,
    currency: string,
    opts?: { sign?: 'auto' | 'always'; compact?: boolean },
  ) => string;
  hidden: boolean;
  defaultCurrency: string;
} {
  const preferences = usePreferences();
  const hidden = preferences?.hideAmounts ?? false;
  const format = useCallback(
    (minor: number, currency: string, opts?: { sign?: 'auto' | 'always'; compact?: boolean }) =>
      hidden ? HIDDEN_AMOUNT : formatMoney(minor, currency, currentLocale(), opts),
    [hidden],
  );
  return { format, hidden, defaultCurrency: preferences?.currency ?? 'EUR' };
}

/** Round icon tile used by transaction rows and the category grid. */
export function CategoryTile({
  icon,
  selected,
  size = 40,
}: {
  icon: string | null | undefined;
  selected?: boolean;
  size?: number;
}) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <View style={[styles.tile, { width: size, height: size }, selected && styles.tileSelected]}>
      {createElement(categoryIcon(icon), {
        size: size * 0.48,
        color: selected ? theme.colors.primary : theme.colors.text,
      })}
    </View>
  );
}

export function paymentLabel(method: string | null): string {
  return method ? t(`finance.payment.${method}` as 'finance.payment.cash') : '';
}

const useStyles = makeStyles((t) => ({
  tile: {
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: t.borderWidth.thin,
    borderColor: 'transparent',
  },
  tileSelected: { borderColor: t.colors.primary, backgroundColor: t.colors.blush },
}));

/** Stored amount → text for an input field, with the UI language's decimal separator ("18,40"). */
export function amountInputText(minor: number, currency: string): string {
  const text = toDecimalString(minor, currency);
  return currentLocale().startsWith('ru') ? text.replace('.', ',') : text;
}
