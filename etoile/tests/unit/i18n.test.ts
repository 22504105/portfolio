import { t } from '@/i18n';
import { QUICK_CREATE_ITEMS, isQuickCreateKind } from '@/features/quick-create/items';

describe('t()', () => {
  it('returns strings by key and interpolates params', () => {
    expect(t('tabs.today')).toBe('Today');
    expect(t('a11y.progress', { done: 5, total: 8 })).toBe('5 of 8 done');
  });

  it('every quick-create item has a label', () => {
    for (const item of QUICK_CREATE_ITEMS) {
      expect(t(item.labelKey)).not.toBe(item.labelKey);
    }
  });
});

describe('quick-create items', () => {
  it('lists the ten items from SPEC §8 in order', () => {
    expect(QUICK_CREATE_ITEMS.map((i) => i.kind)).toEqual([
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
    ]);
  });

  it('validates route params', () => {
    expect(isQuickCreateKind('habit')).toBe(true);
    expect(isQuickCreateKind('nonsense')).toBe(false);
    expect(isQuickCreateKind(undefined)).toBe(false);
  });
});
