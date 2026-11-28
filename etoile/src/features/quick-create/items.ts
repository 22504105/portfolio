import {
  Banknote,
  BookOpen,
  Calendar,
  CircleCheck,
  Flag,
  Folder,
  Lightbulb,
  NotebookPen,
  Repeat,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';

import type { TranslationKey } from '@/i18n';
import type { ColorKey } from '@/theme';

export const QUICK_CREATE_KINDS = [
  'task',
  'event',
  'note',
  'journal',
  'idea',
  'project',
  'goal',
  'habit',
  'expense',
  'income',
] as const;

export type QuickCreateKind = (typeof QUICK_CREATE_KINDS)[number];

export function isQuickCreateKind(value: unknown): value is QuickCreateKind {
  return typeof value === 'string' && (QUICK_CREATE_KINDS as readonly string[]).includes(value);
}

export type QuickCreateItem = {
  kind: QuickCreateKind;
  labelKey: TranslationKey;
  icon: LucideIcon;
  /** Badge fill; `null` = outline badge. */
  fill: ColorKey | null;
  /** Outline colour for outline badges. */
  outline?: ColorKey;
  iconColor: ColorKey;
  /** Roadmap phase in which the form starts working (SPEC §23). */
  phase: string;
};

/**
 * Quick-create badges (SPEC §6.2, approved design 08-quick-create). Order = sheet order.
 * Deviations for the 3:1 icon minimum (docs/design-system.md, DS-1): Habit and Income use a
 * `text` icon (cream on sage ≈ 2:1, sageDeep on sage 2.8:1 / 2.0:1 dark); Idea uses `primary`
 * instead of `rosewood` on blush (2.7:1 → 3.7:1).
 */
export const QUICK_CREATE_ITEMS: readonly QuickCreateItem[] = [
  {
    kind: 'task',
    labelKey: 'quickCreate.task',
    icon: CircleCheck,
    fill: null,
    outline: 'text',
    iconColor: 'text',
    phase: 'Phase 1c',
  },
  {
    kind: 'event',
    labelKey: 'quickCreate.event',
    icon: Calendar,
    fill: 'rosewood',
    iconColor: 'onPrimary',
    phase: 'Phase 2',
  },
  {
    kind: 'note',
    labelKey: 'quickCreate.note',
    icon: NotebookPen,
    fill: 'misty',
    iconColor: 'text',
    phase: 'Phase 3',
  },
  {
    kind: 'journal',
    labelKey: 'quickCreate.journal',
    icon: BookOpen,
    fill: 'blush',
    iconColor: 'text',
    phase: 'Phase 3',
  },
  {
    kind: 'idea',
    labelKey: 'quickCreate.idea',
    icon: Lightbulb,
    fill: 'blush',
    iconColor: 'primary',
    phase: 'Phase 3',
  },
  {
    kind: 'project',
    labelKey: 'quickCreate.project',
    icon: Folder,
    fill: null,
    outline: 'rosewood',
    iconColor: 'rosewood',
    phase: 'Phase 3',
  },
  {
    kind: 'goal',
    labelKey: 'quickCreate.goal',
    icon: Flag,
    fill: 'misty',
    iconColor: 'text',
    phase: 'Phase 4',
  },
  {
    kind: 'habit',
    labelKey: 'quickCreate.habit',
    icon: Repeat,
    fill: 'sage',
    iconColor: 'text',
    phase: 'Phase 1c',
  },
  {
    kind: 'expense',
    labelKey: 'quickCreate.expense',
    icon: Banknote,
    fill: 'text',
    iconColor: 'bg',
    phase: 'Phase 5',
  },
  {
    kind: 'income',
    labelKey: 'quickCreate.income',
    icon: Wallet,
    fill: 'sage',
    iconColor: 'text',
    phase: 'Phase 5',
  },
];

export function quickCreateItem(kind: QuickCreateKind): QuickCreateItem {
  const item = QUICK_CREATE_ITEMS.find((i) => i.kind === kind);
  if (!item) throw new Error(`Unknown quick-create kind: ${kind}`);
  return item;
}
