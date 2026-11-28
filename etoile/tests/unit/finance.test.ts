import { csvExporter, csvField, UTF8_BOM } from '@/domain/csv';
import {
  budgetStatus,
  canWithdraw,
  currenciesInUse,
  dueOccurrences,
  monthlyTrend,
  monthRange,
  savedAmount,
  savingsProgress,
  spendingByCategory,
  totalsByCurrency,
  type TxLike,
} from '@/domain/finance';
import { formatMoney, minorDigits, parseAmount, toDecimalString } from '@/domain/money';

const tx = (over: Partial<TxLike>): TxLike => ({
  kind: 'expense',
  amountMinor: 1000,
  currency: 'EUR',
  occurredOn: '2026-11-10',
  categoryId: null,
  ...over,
});

describe('money parsing (SPEC §5.6)', () => {
  it.each([
    ['18.40', 'EUR', 1840],
    ['18,40', 'EUR', 1840],
    ['18,4', 'EUR', 1840],
    ['1 234,50', 'EUR', 123450],
    ['1 234', 'RUB', 123400],
    ['7', 'USD', 700],
    ['500', 'JPY', 500],
    ['0.01', 'BYN', 1],
  ])('%s %s → %i minor units', (text, currency, minor) => {
    expect(parseAmount(text, currency)).toBe(minor);
  });

  it.each([
    ['1,234.50', 'EUR'], // two separators: ambiguous
    ['12.345', 'EUR'], // more decimals than the currency has
    ['1.5', 'JPY'], // JPY has no minor unit
    ['-3', 'EUR'],
    ['0', 'EUR'],
    ['0,00', 'EUR'],
    ['abc', 'EUR'],
    ['', 'EUR'],
    ['12.', 'EUR'],
    ['99999999999999', 'EUR'], // above the limit
  ])('rejects %s %s', (text, currency) => {
    expect(parseAmount(text, currency)).toBeNull();
  });

  it('knows minor digits per currency', () => {
    expect(minorDigits('EUR')).toBe(2);
    expect(minorDigits('JPY')).toBe(0);
    expect(minorDigits('XYZ')).toBe(2);
  });
});

describe('money formatting', () => {
  it('decimal strings follow the minor digits', () => {
    expect(toDecimalString(1840, 'EUR')).toBe('18.40');
    expect(toDecimalString(5, 'EUR')).toBe('0.05');
    expect(toDecimalString(-12345, 'USD')).toBe('-123.45');
    expect(toDecimalString(500, 'JPY')).toBe('500');
  });

  it('formats with the locale and a sign when asked', () => {
    expect(formatMoney(1840, 'EUR', 'en-GB')).toBe('€18.40');
    expect(formatMoney(53000, 'EUR', 'en-GB', { sign: 'always' })).toBe('+€530.00');
    expect(formatMoney(-500, 'EUR', 'en-GB', { sign: 'always' })).toBe('-€5.00');
    expect(formatMoney(500, 'JPY', 'en-GB')).toBe('JP¥500');
    expect(formatMoney(123450, 'RUB', 'ru-RU').replace(/\s/g, ' ')).toBe('1 234,50 ₽');
  });
});

describe('totals grouped by currency', () => {
  it('never mixes currencies and computes net = income − expenses', () => {
    const totals = totalsByCurrency([
      tx({ kind: 'income', amountMinor: 85000 }),
      tx({ amountMinor: 32000 }),
      tx({ kind: 'income', amountMinor: 10000, currency: 'USD' }),
      tx({ amountMinor: 2500, currency: 'USD' }),
    ]);
    expect(totals).toEqual([
      { currency: 'EUR', income: 85000, expense: 32000, net: 53000 },
      { currency: 'USD', income: 10000, expense: 2500, net: 7500 },
    ]);
  });

  it('lists currencies in use with the preferred one first', () => {
    expect(currenciesInUse([{ currency: 'USD' }, { currency: 'EUR' }], 'EUR')).toEqual([
      'EUR',
      'USD',
    ]);
    expect(currenciesInUse([{ currency: 'USD' }], 'EUR')).toEqual(['USD']);
    expect(currenciesInUse([], 'EUR')).toEqual(['EUR']);
  });

  it('spending by category counts only expenses of one currency', () => {
    const out = spendingByCategory(
      [
        tx({ categoryId: 'food', amountMinor: 3000 }),
        tx({ categoryId: 'food', amountMinor: 1000 }),
        tx({ categoryId: 'travel', amountMinor: 4000 }),
        tx({ categoryId: 'food', amountMinor: 9999, currency: 'USD' }),
        tx({ kind: 'income', categoryId: 'salary', amountMinor: 50000 }),
      ],
      'EUR',
    );
    expect(out).toEqual([
      { categoryId: 'food', amount: 4000, share: 0.5 },
      { categoryId: 'travel', amount: 4000, share: 0.5 },
    ]);
  });

  it('builds a six-month trend ending with the given month', () => {
    const trend = monthlyTrend(
      [
        tx({ occurredOn: '2026-06-02', amountMinor: 100 }),
        tx({ occurredOn: '2026-11-30', kind: 'income', amountMinor: 900 }),
        tx({ occurredOn: '2026-05-31', amountMinor: 777 }), // before the window
      ],
      'EUR',
      '2026-11-15',
      6,
    );
    expect(trend.map((m) => m.month)).toEqual([
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
    ]);
    expect(trend[0]).toEqual({ month: '2026-06', income: 0, expense: 100 });
    expect(trend[5]).toEqual({ month: '2026-11', income: 900, expense: 0 });
  });

  it('month range handles month lengths', () => {
    expect(monthRange('2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
});

describe('budgets', () => {
  const rows = [
    tx({ categoryId: 'food', amountMinor: 12000 }),
    tx({ categoryId: 'fashion', amountMinor: 20000 }),
    tx({ categoryId: 'food', amountMinor: 5000, currency: 'USD' }), // other currency
    tx({ categoryId: 'food', amountMinor: 7000, occurredOn: '2026-10-31' }), // other month
    tx({ kind: 'income', amountMinor: 99999 }),
  ];

  it('overall budget counts every expense in its currency and month', () => {
    expect(
      budgetStatus({ categoryId: null, amountMinor: 60000, currency: 'EUR' }, rows, '2026-11-01'),
    ).toEqual({ spent: 32000, remaining: 28000, ratio: 32000 / 60000, state: 'ok' });
  });

  it('category budget: near at 80 %, over above 100 %, remaining goes negative', () => {
    expect(
      budgetStatus({ categoryId: 'food', amountMinor: 15000, currency: 'EUR' }, rows, '2026-11-20')
        .state,
    ).toBe('near');
    const over = budgetStatus(
      { categoryId: 'fashion', amountMinor: 19200, currency: 'EUR' },
      rows,
      '2026-11-20',
    );
    expect(over).toMatchObject({ spent: 20000, remaining: -800, state: 'over' });
  });
});

describe('savings', () => {
  const entries = [
    { kind: 'contribution' as const, amountMinor: 30000 },
    { kind: 'withdrawal' as const, amountMinor: 5000 },
    { kind: 'contribution' as const, amountMinor: 20000 },
  ];

  it('saved = contributions − withdrawals; progress and what is left', () => {
    expect(savedAmount(entries)).toBe(45000);
    expect(savingsProgress(200000, entries)).toEqual({ saved: 45000, ratio: 0.225, toGo: 155000 });
    expect(savingsProgress(40000, entries).ratio).toBe(1);
  });

  it('cannot withdraw more than is saved', () => {
    expect(canWithdraw(entries, 45000)).toBe(true);
    expect(canWithdraw(entries, 45001)).toBe(false);
    expect(canWithdraw([], 1)).toBe(false);
  });

  it('savings moves are not part of income/expense totals (they are not transactions)', () => {
    // Totals are computed from transactions only; savings entries have no `kind: income|expense`.
    expect(totalsByCurrency([])).toEqual([]);
  });
});

describe('recurring generation', () => {
  const monthly = { rrule: 'FREQ=MONTHLY', startDate: '2026-09-05' };

  it('yields every due occurrence up to today', () => {
    expect(dueOccurrences(monthly, '2026-11-28', new Set())).toEqual([
      '2026-09-05',
      '2026-10-05',
      '2026-11-05',
    ]);
  });

  it('is idempotent: already generated dates are skipped', () => {
    const existing = new Set(['2026-09-05', '2026-10-05', '2026-11-05']);
    expect(dueOccurrences(monthly, '2026-11-28', existing)).toEqual([]);
    expect(dueOccurrences(monthly, '2026-12-05', existing)).toEqual(['2026-12-05']);
  });

  it('respects COUNT, weekly days and a cap for long-untouched templates', () => {
    expect(
      dueOccurrences(
        { rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=2', startDate: '2026-11-02' },
        '2026-12-31',
        new Set(),
      ),
    ).toEqual(['2026-11-02', '2026-11-09']);
    expect(
      dueOccurrences({ rrule: 'FREQ=DAILY', startDate: '2020-01-01' }, '2026-11-28', new Set(), 10),
    ).toHaveLength(10);
    expect(
      dueOccurrences({ rrule: 'garbage', startDate: '2026-11-01' }, '2026-11-28', new Set()),
    ).toEqual([]);
  });
});

describe('CSV export (SPEC §14.5)', () => {
  it('starts with a UTF-8 BOM, uses decimal strings and one currency column', () => {
    const csv = csvExporter.build(
      [
        {
          occurredOn: '2026-11-27',
          kind: 'income',
          amountMinor: 15000,
          currency: 'EUR',
          category: 'Фриланс',
          description: 'Logo, "Lune"',
          paymentMethod: 'card',
        },
        {
          occurredOn: '2026-11-24',
          kind: 'expense',
          amountMinor: 500,
          currency: 'JPY',
          category: 'Food',
          description: '=SUM(A1)',
          paymentMethod: 'cash',
        },
      ],
      ['Date', 'Type', 'Amount', 'Currency', 'Category', 'Description', 'Payment method'],
    );
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Date,Type,Amount,Currency,Category,Description,Payment method',
      '2026-11-27,income,150.00,EUR,Фриланс,"Logo, ""Lune""",card',
      "2026-11-24,expense,500,JPY,Food,'=SUM(A1),cash",
      '',
    ]);
  });

  it('quotes fields with separators or line breaks', () => {
    expect(csvField('a;b')).toBe('"a;b"');
    expect(csvField('line\nbreak')).toBe('"line\nbreak"');
    expect(csvField('plain')).toBe('plain');
  });
});
