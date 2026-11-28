import {
  addDays,
  daysBetween,
  diffDays,
  isDay,
  localDay,
  startOfWeek,
  weekday,
} from '@/domain/dates';
import { dailyCompletion } from '@/domain/completion';
import {
  completionRate,
  currentStreak,
  isDue,
  isLogComplete,
  isScheduledDay,
  longestStreak,
  type HabitLogSpec,
  type HabitSpec,
} from '@/domain/habits';

// 2026-11-28 is a Saturday. With Monday as first day, its week is Mon 23 … Sun 29.
const TODAY = '2026-11-28';
const MON = 1;
const SUN = 0;

const daily = (over: Partial<HabitSpec> = {}): HabitSpec => ({
  trackingType: 'done',
  targetQuantity: null,
  frequencyType: 'daily',
  weekdays: null,
  timesPerWeek: null,
  startDate: '2026-11-01',
  ...over,
});
const logs = (...days: string[]): HabitLogSpec[] =>
  days.map((logDate) => ({ logDate, quantity: 1 }));
const bit = (...days: number[]) => days.reduce((m, d) => m | (1 << d), 0);

describe('dates', () => {
  it('validates real calendar days only', () => {
    expect(isDay('2026-02-28')).toBe(true);
    expect(isDay('2026-02-29')).toBe(false);
    expect(isDay('2028-02-29')).toBe(true);
    expect(isDay('2026-13-01')).toBe(false);
    expect(isDay('26-11-28')).toBe(false);
  });

  it('does day arithmetic across month, year and DST boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    // Europe changes clocks on 2026-03-29 and 2026-10-25; days stay whole.
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(diffDays('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toEqual([
      '2026-10-24',
      '2026-10-25',
      '2026-10-26',
    ]);
  });

  it('knows weekdays and week starts', () => {
    expect(weekday(TODAY)).toBe(6);
    expect(startOfWeek(TODAY, MON)).toBe('2026-11-23');
    expect(startOfWeek(TODAY, SUN)).toBe('2026-11-22');
    expect(startOfWeek('2026-11-23', MON)).toBe('2026-11-23');
  });

  it('computes the local day of a moment in a time zone', () => {
    const lateEvening = new Date('2026-11-28T22:30:00Z');
    expect(localDay(lateEvening, 'Europe/Moscow')).toBe('2026-11-29');
    expect(localDay(lateEvening, 'America/New_York')).toBe('2026-11-28');
  });
});

describe('occurrence completion', () => {
  it('done habits need any log; count/duration need the target', () => {
    expect(isLogComplete(daily(), { logDate: TODAY, quantity: 1 })).toBe(true);
    expect(isLogComplete(daily(), undefined)).toBe(false);
    const water = daily({ trackingType: 'count', targetQuantity: 8 });
    expect(isLogComplete(water, { logDate: TODAY, quantity: 5 })).toBe(false);
    expect(isLogComplete(water, { logDate: TODAY, quantity: 8 })).toBe(true);
    const yoga = daily({ trackingType: 'duration', targetQuantity: 20 });
    expect(isLogComplete(yoga, { logDate: TODAY, quantity: 25 })).toBe(true);
  });
});

describe('scheduled day', () => {
  it('respects start date, today, weekdays and pauses', () => {
    const h = daily({ startDate: '2026-11-10' });
    expect(isScheduledDay(h, '2026-11-09', TODAY, [])).toBe(false);
    expect(isScheduledDay(h, '2026-11-10', TODAY, [])).toBe(true);
    expect(isScheduledDay(h, '2026-11-29', TODAY, [])).toBe(false); // future
    expect(
      isScheduledDay(h, '2026-11-15', TODAY, [{ startDate: '2026-11-14', endDate: '2026-11-16' }]),
    ).toBe(false);
    expect(
      isScheduledDay(h, '2026-11-20', TODAY, [{ startDate: '2026-11-18', endDate: null }]),
    ).toBe(false);

    const gym = daily({ frequencyType: 'weekdays', weekdays: bit(1, 3, 5) }); // Mon, Wed, Fri
    expect(isScheduledDay(gym, '2026-11-27', TODAY, [])).toBe(true); // Fri
    expect(isScheduledDay(gym, TODAY, TODAY, [])).toBe(false); // Sat
  });
});

describe('current streak — daily', () => {
  it('counts consecutive completed days and an unfinished today does not break it', () => {
    const h = daily();
    expect(currentStreak(h, logs('2026-11-25', '2026-11-26', '2026-11-27'), [], TODAY, MON)).toBe(
      3,
    );
    expect(currentStreak(h, logs('2026-11-26', '2026-11-27', TODAY), [], TODAY, MON)).toBe(3);
  });

  it('breaks on a missed past day', () => {
    expect(
      currentStreak(daily(), logs('2026-11-24', '2026-11-25', '2026-11-27'), [], TODAY, MON),
    ).toBe(1);
  });

  it('skips paused days instead of counting them as failures', () => {
    const pauses = [{ startDate: '2026-11-25', endDate: '2026-11-26' }];
    expect(
      currentStreak(daily(), logs('2026-11-23', '2026-11-24', '2026-11-27'), pauses, TODAY, MON),
    ).toBe(3);
  });

  it('never counts days before the start date', () => {
    expect(
      currentStreak(
        daily({ startDate: '2026-11-27' }),
        logs('2026-11-26', '2026-11-27'),
        [],
        TODAY,
        MON,
      ),
    ).toBe(1);
  });

  it('is zero for a brand-new habit with no logs', () => {
    expect(currentStreak(daily({ startDate: TODAY }), [], [], TODAY, MON)).toBe(0);
  });
});

describe('current streak — selected weekdays', () => {
  it('skips rest days (unscheduled days are not failures)', () => {
    const gym = daily({ frequencyType: 'weekdays', weekdays: bit(1, 3, 5) });
    // Mon 23, Wed 25, Fri 27 done; Tue/Thu are rest days; today Sat is not scheduled.
    expect(currentStreak(gym, logs('2026-11-23', '2026-11-25', '2026-11-27'), [], TODAY, MON)).toBe(
      3,
    );
    // Missing Wed 25 breaks it.
    expect(currentStreak(gym, logs('2026-11-23', '2026-11-27'), [], TODAY, MON)).toBe(1);
  });
});

describe('current streak — count habits', () => {
  it('only days that reach the target count', () => {
    const water = daily({ trackingType: 'count', targetQuantity: 8 });
    const history: HabitLogSpec[] = [
      { logDate: '2026-11-26', quantity: 8 },
      { logDate: '2026-11-27', quantity: 9 },
      { logDate: TODAY, quantity: 3 }, // in progress today
    ];
    expect(currentStreak(water, history, [], TODAY, MON)).toBe(2);
  });
});

describe('current streak — N times per week', () => {
  const thrice = daily({
    frequencyType: 'times_per_week',
    timesPerWeek: 3,
    startDate: '2026-11-02',
  });

  it('counts consecutive weeks that met the target; the current week does not break it', () => {
    const history = logs(
      '2026-11-02',
      '2026-11-04',
      '2026-11-06', // week of Nov 2: met
      '2026-11-09',
      '2026-11-10',
      '2026-11-12', // met
      '2026-11-16',
      '2026-11-18',
      '2026-11-21', // met
      '2026-11-24', // current week (Mon 23 – Sun 29): 1 of 3, still in progress
    );
    expect(currentStreak(thrice, history, [], TODAY, MON)).toBe(3);
  });

  it('counts the current week once it is met', () => {
    const history = logs(
      '2026-11-16',
      '2026-11-18',
      '2026-11-21',
      '2026-11-23',
      '2026-11-25',
      '2026-11-27',
    );
    expect(currentStreak(thrice, history, [], TODAY, MON)).toBe(2);
  });

  it('respects the first day of the week', () => {
    // Sun 22 belongs to the current week when weeks start on Sunday, to the previous one otherwise.
    const history = logs(
      '2026-11-15',
      '2026-11-16',
      '2026-11-17',
      '2026-11-22',
      '2026-11-24',
      '2026-11-26',
    );
    // Sunday weeks: 22–28 met (22, 24, 26) and 15–21 met (15, 16, 17) → 2.
    expect(currentStreak(thrice, history, [], TODAY, SUN)).toBe(2);
    // Monday weeks: 23–29 has 2 (in progress), 16–22 met (16, 17, 22), 9–15 has only 15 → 1.
    expect(currentStreak(thrice, history, [], TODAY, MON)).toBe(1);
  });

  it('a fully paused week is skipped, not failed', () => {
    const pauses = [{ startDate: '2026-11-09', endDate: '2026-11-15' }];
    const history = logs(
      '2026-11-02',
      '2026-11-04',
      '2026-11-06',
      '2026-11-16',
      '2026-11-18',
      '2026-11-20',
    );
    expect(currentStreak(thrice, history, pauses, TODAY, MON)).toBe(2);
  });
});

describe('longest streak', () => {
  it('finds the best run in the history', () => {
    const history = logs(
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-06',
      '2026-11-07',
      TODAY,
    );
    expect(longestStreak(daily(), history, [], TODAY, MON)).toBe(4);
  });

  it('works for weekly habits', () => {
    const thrice = daily({
      frequencyType: 'times_per_week',
      timesPerWeek: 2,
      startDate: '2026-11-02',
    });
    const history = logs('2026-11-02', '2026-11-03', '2026-11-09', '2026-11-10', '2026-11-23');
    expect(longestStreak(thrice, history, [], TODAY, MON)).toBe(2);
  });
});

describe('completion rate', () => {
  it('daily: completed scheduled days ÷ scheduled days, past and today only', () => {
    const h = daily({ startDate: '2026-11-21' }); // 8 days up to today
    const rate = completionRate(
      h,
      logs('2026-11-21', '2026-11-22', '2026-11-25', '2026-11-26'),
      [],
      '2026-11-01',
      '2026-11-30',
      TODAY,
      MON,
    );
    expect(rate).toEqual({ completed: 4, scheduled: 8, ratio: 0.5 });
  });

  it('excludes paused days and rest days from the denominator', () => {
    const gym = daily({
      frequencyType: 'weekdays',
      weekdays: bit(1, 3, 5),
      startDate: '2026-11-23',
    });
    const rate = completionRate(
      gym,
      logs('2026-11-23', '2026-11-27'),
      [{ startDate: '2026-11-25', endDate: '2026-11-25' }],
      '2026-11-23',
      '2026-11-29',
      TODAY,
      MON,
    );
    expect(rate).toEqual({ completed: 2, scheduled: 2, ratio: 1 });
  });

  it('weekly: an unfinished current week never lowers the rate', () => {
    const twice = daily({
      frequencyType: 'times_per_week',
      timesPerWeek: 2,
      startDate: '2026-11-16',
    });
    // Week 16–22: 1 of 2. Current week 23–29: 1 so far (counted as 1 of 1 while in progress).
    const rate = completionRate(
      twice,
      logs('2026-11-17', '2026-11-24'),
      [],
      '2026-11-16',
      '2026-11-29',
      TODAY,
      MON,
    );
    expect(rate).toEqual({ completed: 2, scheduled: 3, ratio: 2 / 3 });
  });

  it('returns null when nothing was scheduled', () => {
    expect(
      completionRate(
        daily({ startDate: '2026-12-01' }),
        [],
        [],
        '2026-11-01',
        '2026-11-30',
        TODAY,
        MON,
      ),
    ).toBeNull();
  });
});

describe('isDue (Today)', () => {
  it('weekly habits stay due until the week target is met, and remain listed once done today', () => {
    const twice = daily({ frequencyType: 'times_per_week', timesPerWeek: 2 });
    expect(isDue(twice, TODAY, logs('2026-11-24'), [], MON)).toBe(true);
    expect(isDue(twice, TODAY, logs('2026-11-24', '2026-11-25'), [], MON)).toBe(false);
    expect(isDue(twice, TODAY, logs('2026-11-24', TODAY), [], MON)).toBe(true);
  });
});

describe('daily completion (Today)', () => {
  it('counts the day’s tasks (not cancelled) and due habits', () => {
    const result = dailyCompletion(
      TODAY,
      [
        { date: TODAY, status: 'completed' },
        { date: TODAY, status: 'todo' },
        { date: TODAY, status: 'cancelled' },
        { date: null, status: 'todo' }, // inbox
        { date: '2026-11-29', status: 'todo' }, // tomorrow
      ],
      [
        { habit: daily(), logs: logs(TODAY), pauses: [] },
        { habit: daily(), logs: [], pauses: [{ startDate: '2026-11-27', endDate: null }] }, // paused
        { habit: { ...daily(), archivedAt: '2026-11-20T00:00:00Z' }, logs: [], pauses: [] }, // archived
        { habit: daily({ frequencyType: 'weekdays', weekdays: bit(1) }), logs: [], pauses: [] }, // Mondays
      ],
      MON,
    );
    expect(result).toEqual({ done: 2, planned: 3 });
  });

  it('returns null instead of 0% when nothing is planned', () => {
    expect(dailyCompletion(TODAY, [], [], MON)).toBeNull();
  });
});
