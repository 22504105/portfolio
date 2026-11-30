import { deviceTimeZone } from '@/config/timezone';
import type { Repositories } from '@/db/repositories';
import { addDays, type Day } from '@/domain/dates';
import { addMinutesIso, localToIso } from '@/domain/time';
import { ensureFinanceCategories } from '@/features/finance/categories';
import { completeOnboarding } from '@/features/onboarding/complete';

import { seedShowcase } from './showcase';

/**
 * Development-only demo data (SPEC §19.4). Written only into `etoile-demo.db`, never into a user's
 * file, and only reachable when `isDevEnv` is true — the preview APK strips the import. Sample
 * names come from the approved designs (allowed in the demo DB only, SPEC §7).
 *
 * Idempotent: does nothing if the demo database was already onboarded.
 */
export function seedDemoData(
  repos: Repositories,
  today: Day,
  labels: Parameters<typeof completeOnboarding>[2],
  nowIso: string,
  language: 'en' | 'ru' = 'en',
): boolean {
  if (repos.preferences.get().onboardedAt) return false;
  const tr = (en: string, ru: string) => (language === 'ru' ? ru : en);

  completeOnboarding(
    repos,
    {
      name: tr('Emma', 'Эмма'),
      language,
      interests: ['university', 'graphicDesign', 'wellness'],
      weekStart: 1,
      timeFormat: '24h',
      plannerStart: '06:00',
      plannerEnd: '23:00',
      currency: 'EUR',
    },
    labels,
    nowIso,
  );

  const taskCategories = repos.categories.list('task');
  const university = taskCategories[0]?.id ?? null;
  const design = taskCategories[1]?.id ?? null;

  const timed = (title: string, time: string, minutes: number, categoryId: string | null) => {
    const startAt = localToIso(today, time);
    return repos.tasks.create({
      title,
      date: today,
      startAt,
      endAt: addMinutesIso(startAt, minutes),
      durationMinutes: minutes,
      categoryId,
    });
  };
  timed(
    tr('Typography lecture notes review', 'Повторить лекцию по типографике'),
    '09:00',
    60,
    university,
  );
  timed(tr('Layout session: magazine spread', 'Вёрстка: разворот журнала'), '12:30', 90, design);
  timed(tr('Call with the printer', 'Звонок в типографию'), '15:30', 15, null);

  const done = repos.tasks.create({
    title: tr('Finish moodboard', 'Закончить мудборд'),
    date: today,
    categoryId: design,
    sortOrder: 0,
  });
  repos.tasks.complete(done.id);
  repos.tasks.create({
    title: tr('Review lecture notes', 'Перечитать конспект'),
    date: today,
    categoryId: university,
    sortOrder: 1,
  });
  repos.tasks.create({
    title: tr('Send project proposal', 'Отправить предложение по проекту'),
    date: today,
    priority: 'high',
    sortOrder: 2,
  });
  repos.tasks.create({
    title: tr('Buy printing paper', 'Купить бумагу для печати'),
    description: 'Hahnemühle 180gsm',
    date: today,
    sortOrder: 3,
  });
  repos.tasks.create({
    title: tr('Plan the portfolio shoot', 'Спланировать съёмку портфолио'),
    date: addDays(today, 1),
  });
  repos.tasks.create({ title: tr('Look for a summer course', 'Найти летний курс') });

  const start = addDays(today, -20);
  const water = repos.habits.create({
    name: tr('Water', 'Вода'),
    icon: 'water',
    color: 'misty',
    trackingType: 'count',
    targetQuantity: 8,
    unit: tr('glasses', 'стаканов'),
    startDate: start,
  });
  const read = repos.habits.create({
    name: tr('Read 20p', 'Читать 20 страниц'),
    icon: 'book',
    startDate: start,
  });
  const sketch = repos.habits.create({
    name: tr('Sketch', 'Скетчи'),
    icon: 'pencil',
    color: 'rosewood',
    trackingType: 'duration',
    targetQuantity: 30,
    startDate: start,
  });
  const french = repos.habits.create({
    name: tr('French', 'Французский'),
    icon: 'sparkles',
    frequencyType: 'weekdays',
    weekdays: 0b0111110,
    startDate: start,
  });
  repos.habits.create({
    name: tr('Journal', 'Дневник'),
    icon: 'moon',
    frequencyType: 'times_per_week',
    timesPerWeek: 3,
    startDate: start,
  });

  // A few weeks of history so streaks and "times per week" have something to count.
  for (let i = 1; i <= 20; i++) {
    const day = addDays(today, -i);
    if (i % 5 !== 0) repos.habitLogs.set({ habitId: read.id, logDate: day, quantity: 1 });
    if (i % 3 !== 0) repos.habitLogs.set({ habitId: water.id, logDate: day, quantity: 8 });
    if (i % 2 === 0) repos.habitLogs.set({ habitId: sketch.id, logDate: day, quantity: 30 });
  }
  repos.habitLogs.set({ habitId: water.id, logDate: today, quantity: 5 });
  repos.habitLogs.set({ habitId: read.id, logDate: today, quantity: 1 });
  repos.habitLogs.set({ habitId: french.id, logDate: today, quantity: 1 });

  seedFinance(repos, today, tr);
  seedShowcase(repos, today, language, deviceTimeZone());
  return true;
}

/** Finance demo (approved design 22-finance): a month of transactions, a budget, a savings goal. */
function seedFinance(
  repos: Repositories,
  today: Day,
  tr: (en: string, ru: string) => string,
): void {
  ensureFinanceCategories(repos);
  const byIcon = (scope: 'income' | 'expense', icon: string) =>
    repos.categories.list(scope).find((c) => c.icon === icon)?.id ?? null;
  const expense = (
    days: number,
    minor: number,
    icon: string,
    description: string,
    paymentMethod: 'cash' | 'card',
  ) =>
    repos.transactions.create({
      kind: 'expense',
      amountMinor: minor,
      currency: 'EUR',
      occurredOn: addDays(today, -days),
      categoryId: byIcon('expense', icon),
      description,
      paymentMethod,
    });
  expense(1, 850, 'food', tr('Café Lune', 'Кафе «Луна»'), 'cash');
  expense(3, 3200, 'education', tr('Art supplies', 'Материалы для рисования'), 'card');
  expense(4, 1840, 'transport', tr('Metro card', 'Проездной'), 'card');
  expense(9, 4500, 'fashion', tr('Vintage scarf', 'Винтажный шарф'), 'card');
  expense(12, 2600, 'food', tr('Groceries', 'Продукты'), 'card');
  for (let m = 1; m <= 5; m++) {
    expense(
      30 * m + 2,
      22000 + m * 1500,
      'housing',
      tr('Studio rent share', 'Доля аренды студии'),
      'card',
    );
    repos.transactions.create({
      kind: 'income',
      amountMinor: 70000 + m * 2500,
      currency: 'EUR',
      occurredOn: addDays(today, -30 * m - 1),
      categoryId: byIcon('income', 'freelance'),
      description: tr('Freelance', 'Фриланс'),
      paymentMethod: 'bank_transfer',
    });
  }
  repos.transactions.create({
    kind: 'income',
    amountMinor: 15000,
    currency: 'EUR',
    occurredOn: addDays(today, -1),
    categoryId: byIcon('income', 'freelance'),
    description: tr('Freelance — logo design', 'Фриланс: логотип'),
    paymentMethod: 'card',
  });
  repos.recurring.create({
    kind: 'expense',
    amountMinor: 1099,
    currency: 'EUR',
    categoryId: byIcon('expense', 'subscriptions'),
    description: 'Spotify',
    paymentMethod: 'card',
    rrule: 'FREQ=MONTHLY',
    startDate: addDays(today, -40),
  });
  repos.recurring.generateDue(today);
  repos.budgets.create({
    categoryId: null,
    amountMinor: 60000,
    currency: 'EUR',
    startMonth: today.slice(0, 7),
  });
  repos.budgets.create({
    categoryId: byIcon('expense', 'food'),
    amountMinor: 20000,
    currency: 'EUR',
    startMonth: today.slice(0, 7),
  });
  const paris = repos.savings.create({
    name: tr('Summer in Paris', 'Лето в Париже'),
    targetMinor: 200000,
    currency: 'EUR',
    deadline: addDays(today, 90),
  });
  repos.savings.addEntry({
    savingsGoalId: paris.id,
    kind: 'contribution',
    amountMinor: 100000,
    occurredOn: addDays(today, -27),
  });
  repos.savings.addEntry({
    savingsGoalId: paris.id,
    kind: 'withdrawal',
    amountMinor: 5000,
    occurredOn: addDays(today, -16),
  });
  repos.savings.addEntry({
    savingsGoalId: paris.id,
    kind: 'contribution',
    amountMinor: 29000,
    occurredOn: addDays(today, -3),
  });
}
