import type { Repositories } from '@/db/repositories';
import { addDays, type Day } from '@/domain/dates';
import { addMinutesIso, localToIso } from '@/domain/time';

/**
 * Richer demo records for the development-only demo database (SPEC §19.4): events, projects, notes,
 * journal, ideas, goals, reflections and half a year of everyday spending, so every screen has
 * something to show. Amounts and days come from a fixed-seed generator: the demo looks random but
 * is the same each time.
 */
type Lang = 'en' | 'ru';

/** Small deterministic generator (mulberry32). */
function generator(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedShowcase(
  repos: Repositories,
  today: Day,
  language: Lang,
  timezone: string,
): void {
  const tr = (en: string, ru: string) => (language === 'ru' ? ru : en);
  const random = generator(2026);
  const between = (min: number, max: number) => Math.floor(min + random() * (max - min + 1));

  seedEvents(repos, today, tr, timezone);
  seedStudio(repos, today, tr);
  seedGoals(repos, today, tr);
  seedTasks(repos, today, tr);
  seedReflections(repos, today, tr, between);
  seedSpending(repos, today, tr, random, between);
}

type Tr = (en: string, ru: string) => string;

function seedEvents(repos: Repositories, today: Day, tr: Tr, timezone: string) {
  const event = (
    offset: number,
    time: string,
    minutes: number,
    title: string,
    location: string | null = null,
    rrule: string | null = null,
  ) => {
    const startAt = localToIso(addDays(today, offset), time);
    repos.events.create({
      title,
      startAt,
      endAt: addMinutesIso(startAt, minutes),
      timezone,
      location,
      ...(rrule ? { rrule } : {}),
    });
  };
  event(0, '10:30', 60, tr('Coffee with Mia', 'Кофе с Машей'), tr('Café Lune', 'Кафе «Луна»'));
  event(0, '18:30', 75, tr('Yoga', 'Йога'), tr('Studio on Pine Street', 'Студия на Сосновой'));
  event(1, '14:00', 45, tr('Dentist', 'Стоматолог'));
  event(2, '19:00', 150, tr('Theatre', 'Театр'), tr('City theatre', 'Городской театр'));
  event(4, '12:00', 90, tr('Family lunch', 'Обед с семьёй'));
  event(-7, '09:00', 90, tr('Typography lecture', 'Лекция по типографике'), null, 'FREQ=WEEKLY');
  event(9, '08:15', 240, tr('Train to the sea', 'Поезд к морю'));
}

function seedStudio(repos: Repositories, today: Day, tr: Tr) {
  const magazine = repos.projects.create({
    name: tr('Magazine redesign', 'Редизайн журнала'),
    description: tr('A 48-page issue about light.', 'Номер на 48 страниц о свете.'),
    status: 'in_progress',
    priority: 'high',
    startDate: addDays(today, -25),
    deadline: addDays(today, 6),
    progressMethod: 'tasks',
  });
  const titles: [string, string, boolean][] = [
    ['Choose typefaces', 'Выбрать шрифты', true],
    ['Build the grid', 'Собрать сетку', true],
    ['Lay out the cover', 'Сверстать обложку', true],
    ['Retouch photos', 'Отретушировать фото', false],
    ['Send to print', 'Отдать в печать', false],
  ];
  titles.forEach(([en, ru, done], i) => {
    const task = repos.tasks.create({
      title: tr(en, ru),
      projectId: magazine.id,
      sortOrder: i,
      date: done ? addDays(today, -6 + i) : addDays(today, i - 2),
    });
    if (done) repos.tasks.complete(task.id);
  });

  const flat = repos.projects.create({
    name: tr('Refresh the flat', 'Обновить квартиру'),
    status: 'in_progress',
    startDate: addDays(today, -10),
    deadline: addDays(today, 40),
    progressMethod: 'milestones',
  });
  const steps = [
    tr('Paint the hallway', 'Покрасить коридор'),
    tr('Hang the shelves', 'Повесить полки'),
    tr('Choose curtains', 'Выбрать шторы'),
    tr('Plants for the balcony', 'Растения на балкон'),
  ].map((title, i) =>
    repos.milestones.add({
      projectId: flat.id,
      title,
      sortOrder: i,
      dueDate: addDays(today, i * 9 - 4),
    }),
  );
  repos.milestones.setDone(steps[0].id, true);
  repos.projects.create({
    name: tr('Portfolio website', 'Сайт-портфолио'),
    status: 'planned',
    deadline: addDays(today, 75),
  });

  const notes: [string, string, string[]][] = [
    [
      tr('Books to read', 'Что почитать'),
      tr(
        '- [x] The Elements of Style\n- [ ] Ways of Seeing\n- [ ] Invisible Cities',
        '- [x] Мастер и Маргарита\n- [ ] Искусство видеть\n- [ ] Невидимые города',
      ),
      [tr('books', 'книги')],
    ],
    [
      tr('Cover ideas', 'Идеи обложки'),
      tr(
        '## Light\nA single window, **long shadows**, cream paper.',
        '## Свет\nОдно окно, **длинные тени**, кремовая бумага.',
      ),
      [tr('design', 'дизайн')],
    ],
    [
      tr('Apple pie', 'Яблочный пирог'),
      tr(
        '1. Four apples\n2. 200 g flour\n3. 40 minutes at 180°',
        '1. Четыре яблока\n2. 200 г муки\n3. 40 минут при 180°',
      ),
      [tr('recipes', 'рецепты')],
    ],
  ];
  notes.forEach(([title, bodyMd, tags], i) => {
    const note = repos.notes.create({
      title,
      bodyMd,
      projectId: i === 1 ? magazine.id : null,
    });
    repos.notes.setTags(note.id, tags);
    if (i === 0) repos.notes.setPinned(note.id, true);
  });

  const entries: [number, number, string, string][] = [
    [
      0,
      4,
      tr('A slow morning', 'Неспешное утро'),
      tr('Coffee, rain and a clear plan.', 'Кофе, дождь и ясный план.'),
    ],
    [
      1,
      5,
      tr('Long walk', 'Долгая прогулка'),
      tr('We reached the old lighthouse.', 'Дошли до старого маяка.'),
    ],
    [
      3,
      2,
      tr('Tired', 'Усталость'),
      tr('Too many calls. Early to bed.', 'Слишком много звонков. Спать пораньше.'),
    ],
    [
      6,
      3,
      tr('Exhibition', 'Выставка'),
      tr('Small rooms, wonderful light.', 'Маленькие залы и чудесный свет.'),
    ],
  ];
  for (const [ago, mood, title, bodyMd] of entries) {
    repos.journal.create({ entryDate: addDays(today, -ago), mood, title, bodyMd });
  }

  repos.ideas.create({
    title: tr('Zine about city windows', 'Зин об окнах города'),
    ideaType: 'design',
  });
  repos.ideas.create({
    title: tr('Playlist for drawing', 'Плейлист для рисования'),
    ideaType: 'music',
  });
  repos.ideas.create({
    title: tr('Linen jacket in sage', 'Льняной жакет цвета шалфея'),
    ideaType: 'fashion',
  });
}

function seedGoals(repos: Repositories, today: Day, tr: Tr) {
  repos.goals.create({
    name: tr('Read 24 books', 'Прочитать 24 книги'),
    category: 'personal',
    progressMethod: 'numeric',
    currentValue: 17,
    targetValue: 24,
    unit: tr('books', 'книг'),
    targetDate: addDays(today, 31),
  });
  const french = repos.goals.create({
    name: tr('French B1', 'Французский B1'),
    category: 'academic',
    progressMethod: 'milestones',
    targetDate: addDays(today, 120),
    motivation: tr('To talk freely in Paris.', 'Свободно говорить в Париже.'),
  });
  const milestones = [
    tr('Finish A2 course', 'Закончить курс A2'),
    tr('100 conversations', '100 разговоров'),
    tr('Mock exam', 'Пробный экзамен'),
  ].map((title, i) => repos.goalMilestones.add({ goalId: french.id, title, sortOrder: i }));
  repos.goalMilestones.setDone(milestones[0].id, true);
  repos.goals.create({
    name: tr('Run 10 km', 'Пробежать 10 км'),
    category: 'wellness',
    progressMethod: 'manual',
    targetDate: addDays(today, 5),
  });
}

function seedTasks(repos: Repositories, today: Day, tr: Tr) {
  const week: [number, string, 'low' | 'medium' | 'high' | 'urgent'][] = [
    [1, tr('Buy a present for Dad', 'Купить подарок папе'), 'high'],
    [1, tr('Pay the internet bill', 'Оплатить интернет'), 'urgent'],
    [2, tr('Wash the windows', 'Помыть окна'), 'low'],
    [3, tr('Renew the library card', 'Продлить читательский билет'), 'medium'],
    [5, tr('Book the hotel', 'Забронировать отель'), 'high'],
  ];
  for (const [offset, title, priority] of week) {
    repos.tasks.create({ title, date: addDays(today, offset), priority });
  }
  const shopping = repos.tasks.create({
    title: tr('Groceries for the weekend', 'Продукты на выходные'),
    date: today,
    sortOrder: 4,
  });
  const items = [tr('Apples', 'Яблоки'), tr('Bread', 'Хлеб'), tr('Olive oil', 'Оливковое масло')];
  items.forEach((title, i) => {
    const sub = repos.subtasks.add({ taskId: shopping.id, title, sortOrder: i });
    if (i === 0) repos.subtasks.setDone(sub.id, true);
  });
  repos.tasks.create({ title: tr('Find a ceramics class', 'Найти курсы керамики') });
  repos.tasks.create({ title: tr('Watch the new film', 'Посмотреть новый фильм') });
  // Last week: mostly done, so reviews and charts have history.
  for (let i = 1; i <= 7; i++) {
    const done = repos.tasks.create({
      title: tr(`Morning pages, day ${i}`, `Утренние страницы, день ${i}`),
      date: addDays(today, -i),
    });
    if (i !== 4) repos.tasks.complete(done.id);
  }
}

function seedReflections(
  repos: Repositories,
  today: Day,
  tr: Tr,
  between: (min: number, max: number) => number,
) {
  for (let i = 1; i <= 10; i++) {
    repos.reflections.save(addDays(today, -i), {
      mood: between(2, 5),
      energy: between(2, 5),
      achievements: tr('Finished the main thing.', 'Главное дело сделано.'),
      gratitude: tr('A good conversation.', 'Хороший разговор.'),
    });
  }
}

function seedSpending(
  repos: Repositories,
  today: Day,
  tr: Tr,
  random: () => number,
  between: (min: number, max: number) => number,
) {
  const expenses = repos.categories.list('expense');
  const incomes = repos.categories.list('income');
  const category = (list: typeof expenses, icon: string) =>
    list.find((c) => c.icon === icon)?.id ?? null;
  const kinds: [string, string, number, number][] = [
    ['food', tr('Groceries', 'Продукты'), 900, 4200],
    ['food', tr('Lunch', 'Обед'), 600, 1800],
    ['transport', tr('Taxi', 'Такси'), 400, 1600],
    ['education', tr('Books', 'Книги'), 900, 3500],
    ['fashion', tr('Clothes', 'Одежда'), 2000, 7500],
  ];
  for (let ago = 0; ago < 180; ago += between(1, 4)) {
    const [icon, description, min, max] = kinds[Math.floor(random() * kinds.length)];
    repos.transactions.create({
      kind: 'expense',
      amountMinor: between(min, max),
      currency: 'EUR',
      occurredOn: addDays(today, -ago),
      categoryId: category(expenses, icon),
      description,
      paymentMethod: random() < 0.7 ? 'card' : 'cash',
    });
  }
  for (let month = 0; month < 6; month++) {
    repos.transactions.create({
      kind: 'income',
      amountMinor: between(165_000, 185_000),
      currency: 'EUR',
      occurredOn: addDays(today, -30 * month - 2),
      categoryId: category(incomes, 'salary') ?? incomes[0]?.id ?? null,
      description: tr('Salary', 'Зарплата'),
      paymentMethod: 'bank_transfer',
    });
  }
}
