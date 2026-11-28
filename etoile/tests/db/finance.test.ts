import { budgetStatus, savingsProgress, totalsByCurrency } from '@/domain/finance';
import { goalProgress } from '@/domain/goals';

import { createTestContext, createTestDb } from '../helpers/db';

function setup() {
  const { db, sqlite } = createTestDb();
  return { db, sqlite, ...createTestContext(db) };
}

describe('transactions', () => {
  it('stores minor units with a currency per record and filters by period, kind, category, currency', () => {
    const { repos } = setup();
    const food = repos.categories.create({ scope: 'expense', name: 'Food' });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 850,
      currency: 'EUR',
      occurredOn: '2026-11-24',
      categoryId: food.id,
      description: 'Café Lune',
      paymentMethod: 'cash',
    });
    repos.transactions.create({
      kind: 'income',
      amountMinor: 15000,
      currency: 'EUR',
      occurredOn: '2026-11-27',
      description: 'Freelance — logo',
    });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 1200,
      currency: 'USD',
      occurredOn: '2026-10-02',
      description: 'Book',
    });

    expect(repos.transactions.list().map((t) => t.description)).toEqual([
      'Freelance — logo',
      'Café Lune',
      'Book',
    ]);
    expect(repos.transactions.list({ from: '2026-11-01', to: '2026-11-30' })).toHaveLength(2);
    expect(repos.transactions.list({ kind: 'income' }).map((t) => t.amountMinor)).toEqual([15000]);
    expect(repos.transactions.list({ categoryId: food.id })).toHaveLength(1);
    expect(repos.transactions.list({ currency: 'USD' })).toHaveLength(1);
    expect(repos.transactions.currencies().sort()).toEqual(['EUR', 'USD']);
    expect(totalsByCurrency(repos.transactions.list())).toEqual([
      { currency: 'EUR', income: 15000, expense: 850, net: 14150 },
      { currency: 'USD', income: 0, expense: 1200, net: -1200 },
    ]);
  });

  it('searches the description and the category name; % and _ match literally', () => {
    const { repos } = setup();
    const travel = repos.categories.create({ scope: 'expense', name: 'Travel' });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 100,
      currency: 'EUR',
      occurredOn: '2026-11-01',
      description: 'Metro card',
    });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 100,
      currency: 'EUR',
      occurredOn: '2026-11-02',
      categoryId: travel.id,
      description: 'Train',
    });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 100,
      currency: 'EUR',
      occurredOn: '2026-11-03',
      description: '50% off',
    });
    expect(repos.transactions.list({ search: 'metro' }).map((t) => t.description)).toEqual([
      'Metro card',
    ]);
    expect(repos.transactions.list({ search: 'travel' }).map((t) => t.description)).toEqual([
      'Train',
    ]);
    expect(repos.transactions.list({ search: '%' }).map((t) => t.description)).toEqual(['50% off']);
    expect(repos.transactions.list({ search: '_' })).toEqual([]);
  });

  it('rejects floats, zero and bad currency codes; delete has Undo', () => {
    const { repos } = setup();
    const base = { kind: 'expense' as const, currency: 'EUR', occurredOn: '2026-11-01' };
    expect(() => repos.transactions.create({ ...base, amountMinor: 18.4 })).toThrow();
    expect(() => repos.transactions.create({ ...base, amountMinor: 0 })).toThrow();
    expect(() =>
      repos.transactions.create({ ...base, amountMinor: 100, currency: 'eur' }),
    ).toThrow();
    const t = repos.transactions.create({ ...base, amountMinor: 100 });
    repos.transactions.remove(t.id);
    expect(repos.transactions.list()).toEqual([]);
    repos.transactions.restore(t.id);
    expect(repos.transactions.list()).toHaveLength(1);
  });
});

describe('recurring transactions', () => {
  it('generation is idempotent and never brings back a deleted occurrence', () => {
    const { repos } = setup();
    const rent = repos.recurring.create({
      kind: 'expense',
      amountMinor: 40000,
      currency: 'EUR',
      description: 'Rent',
      rrule: 'FREQ=MONTHLY',
      startDate: '2026-09-01',
    });
    expect(repos.recurring.generateDue('2026-11-28')).toBe(3);
    expect(repos.recurring.generateDue('2026-11-28')).toBe(0);
    const generated = repos.transactions.list();
    expect(generated.map((t) => t.occurredOn)).toEqual(['2026-11-01', '2026-10-01', '2026-09-01']);
    expect(generated.every((t) => t.recurringId === rent.id)).toBe(true);

    repos.transactions.remove(generated[0].id);
    expect(repos.recurring.generateDue('2026-11-28')).toBe(0);
    expect(repos.transactions.list()).toHaveLength(2);

    expect(repos.recurring.generateDue('2026-12-01')).toBe(1);
    repos.recurring.stop(rent.id);
    expect(repos.recurring.generateDue('2027-03-01')).toBe(0);
  });

  it('the database refuses a duplicate occurrence even if generation ran twice concurrently', () => {
    const { sqlite, repos } = setup();
    const r = repos.recurring.create({
      kind: 'income',
      amountMinor: 100,
      currency: 'EUR',
      rrule: 'FREQ=MONTHLY',
      startDate: '2026-11-01',
    });
    repos.recurring.generateDue('2026-11-01');
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO transactions (id, user_id, created_at, updated_at, version, kind, amount_minor, currency, occurred_on, recurring_id, occurrence_date) VALUES ('x','guest','t','t',1,'income',100,'EUR','2026-11-01',?, '2026-11-01')",
        )
        .run(r.id),
    ).toThrow(/UNIQUE/);
  });
});

describe('budgets', () => {
  it('lists budgets that apply to a month, overall first, and counts only their currency', () => {
    const { repos } = setup();
    const food = repos.categories.create({ scope: 'expense', name: 'Food' });
    repos.budgets.create({
      categoryId: food.id,
      amountMinor: 20000,
      currency: 'EUR',
      startMonth: '2026-11',
    });
    const overall = repos.budgets.create({
      categoryId: null,
      amountMinor: 60000,
      currency: 'EUR',
      startMonth: '2026-10',
    });
    repos.budgets.create({
      categoryId: null,
      amountMinor: 1000,
      currency: 'EUR',
      startMonth: '2027-01',
    });
    expect(repos.budgets.listFor('2026-11').map((b) => b.id)[0]).toBe(overall.id);
    expect(repos.budgets.listFor('2026-11')).toHaveLength(2);
    expect(repos.budgets.listFor('2026-10')).toHaveLength(1);

    repos.transactions.create({
      kind: 'expense',
      amountMinor: 12000,
      currency: 'EUR',
      occurredOn: '2026-11-05',
      categoryId: food.id,
    });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 9000,
      currency: 'USD',
      occurredOn: '2026-11-05',
      categoryId: food.id,
    });
    const status = budgetStatus(overall, repos.transactions.list(), '2026-11-15');
    expect(status).toMatchObject({ spent: 12000, remaining: 48000, state: 'ok' });
  });
});

describe('savings goals', () => {
  it('contributions and withdrawals are separate records and never affect income/expense totals', () => {
    const { repos } = setup();
    const paris = repos.savings.create({
      name: 'Summer in Paris',
      targetMinor: 200000,
      currency: 'EUR',
      deadline: '2027-03-01',
    });
    repos.savings.addEntry({
      savingsGoalId: paris.id,
      kind: 'contribution',
      amountMinor: 30000,
      occurredOn: '2026-11-01',
    });
    repos.savings.addEntry({
      savingsGoalId: paris.id,
      kind: 'withdrawal',
      amountMinor: 5000,
      occurredOn: '2026-11-12',
    });
    expect(() =>
      repos.savings.addEntry({
        savingsGoalId: paris.id,
        kind: 'withdrawal',
        amountMinor: 999999,
        occurredOn: '2026-11-13',
      }),
    ).toThrow(/exceeds/);
    expect(savingsProgress(paris.targetMinor, repos.savings.entries(paris.id))).toMatchObject({
      saved: 25000,
      toGo: 175000,
    });
    expect(repos.transactions.list()).toEqual([]);
    expect(totalsByCurrency(repos.transactions.list())).toEqual([]);
  });

  it('links a personal goal on both sides and feeds its progress', () => {
    const { repos } = setup();
    const goal = repos.goals.create({
      name: 'Save €2,000',
      progressMethod: 'manual',
      manualPercent: 5,
    });
    const savings = repos.savings.create({
      name: 'Paris',
      targetMinor: 200000,
      currency: 'EUR',
      goalId: goal.id,
    });
    expect(repos.goals.get(goal.id)!.savingsGoalId).toBe(savings.id);
    repos.savings.addEntry({
      savingsGoalId: savings.id,
      kind: 'contribution',
      amountMinor: 50000,
      occurredOn: '2026-11-01',
    });
    const ratio = savingsProgress(savings.targetMinor, repos.savings.entries(savings.id)).ratio;
    expect(goalProgress(repos.goals.get(goal.id)!, [], ratio)).toBe(0.25);

    repos.savings.update(savings.id, { goalId: null });
    expect(repos.goals.get(goal.id)!.savingsGoalId).toBeNull();
    repos.savings.update(savings.id, { goalId: goal.id });
    repos.savings.remove(savings.id);
    expect(repos.goals.get(goal.id)!.savingsGoalId).toBeNull();
    repos.savings.restore(savings.id);
    expect(repos.goals.get(goal.id)!.savingsGoalId).toBe(savings.id);
  });
});
