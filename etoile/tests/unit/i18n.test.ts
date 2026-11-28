import { en } from '@/i18n/en';
import { ru } from '@/i18n/ru';
import { i18n, setLanguage, t } from '@/i18n';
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

function flatKeys(node: object, prefix = ''): string[] {
  return Object.entries(node).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : flatKeys(v as object, `${prefix}${k}.`),
  );
}
const stripPlural = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, '');

describe('dictionaries', () => {
  it('Russian has every English key (plural groups compared by base key)', () => {
    const enKeys = new Set(flatKeys(en).map(stripPlural));
    const ruKeys = new Set(flatKeys(ru).map(stripPlural));
    expect([...enKeys].filter((k) => !ruKeys.has(k))).toEqual([]);
    expect([...ruKeys].filter((k) => !enKeys.has(k))).toEqual([]);
  });

  it('Russian plural groups define one, few, many and other', () => {
    const groups = flatKeys(ru).filter((k) => /_(one|few|many|other)$/.test(k));
    const bases = new Set(groups.map(stripPlural));
    for (const base of bases) {
      for (const form of ['one', 'few', 'many', 'other']) {
        expect(groups).toContain(`${base}_${form}`);
      }
    }
  });
});

describe('Russian plurals (SPEC §5.8)', () => {
  afterAll(() => setLanguage('en'));

  it.each([
    [1, '1 задача'],
    [2, '2 задачи'],
    [4, '4 задачи'],
    [5, '5 задач'],
    [11, '11 задач'],
    [12, '12 задач'],
    [21, '21 задача'],
    [22, '22 задачи'],
    [25, '25 задач'],
    [101, '101 задача'],
    [111, '111 задач'],
  ])('%i → %s', async (count, expected) => {
    await i18n.changeLanguage('ru');
    expect(t('count.tasks', { count })).toBe(expected);
  });

  it('English uses one / other', async () => {
    await i18n.changeLanguage('en');
    expect(t('count.tasks', { count: 1 })).toBe('1 task');
    expect(t('count.tasks', { count: 5 })).toBe('5 tasks');
  });

  it('switches the whole dictionary', async () => {
    await i18n.changeLanguage('ru');
    expect(t('tabs.today')).toBe('Сегодня');
    expect(t('greeting.eyebrowMorning')).toBe('Bonjour'); // the French brand line stays French
    await i18n.changeLanguage('en');
    expect(t('tabs.today')).toBe('Today');
  });
});

describe('Intl.PluralRules on Hermes', () => {
  it('the polyfill restores Russian plural categories when the engine has none', () => {
    const intl = Intl as { PluralRules?: unknown };
    const original = intl.PluralRules;
    // Hermes (the app's JS engine) ships without Intl.PluralRules; Node has it, so remove it here.
    delete intl.PluralRules;
    try {
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- re-run the side-effect import
        require('intl-pluralrules');
      });
      const rules = new Intl.PluralRules('ru');
      expect([0, 1, 2, 5, 21].map((n) => rules.select(n))).toEqual([
        'many',
        'one',
        'few',
        'many',
        'one',
      ]);
    } finally {
      intl.PluralRules = original;
    }
  });
});
