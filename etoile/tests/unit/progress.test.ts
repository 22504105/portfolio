import { localDay } from '@/domain/dates';
import { goalProgress } from '@/domain/goals';
import { habitStats, monthHeatmap, pauseStartDay, weekCells } from '@/domain/habitStats';
import { currentStreak, longestStreak, type HabitSpec } from '@/domain/habits';
import { combinedRate, moodSummary, periodRange, shiftPeriod } from '@/domain/reviews';

const habit = (over: Partial<HabitSpec> = {}): HabitSpec => ({
  trackingType: 'done',
  targetQuantity: null,
  frequencyType: 'daily',
  weekdays: null,
  timesPerWeek: null,
  startDate: '2026-11-01',
  ...over,
});
const logs = (...days: string[]) => days.map((logDate) => ({ logDate, quantity: 1 }));
const bit = (...d: number[]) => d.reduce((m, x) => m | (1 << x), 0);

describe('goal progress (SPEC §5.9)', () => {
  const base = { manualPercent: null, currentValue: null, targetValue: null };
  it('manual uses the stored percentage, clamped', () => {
    expect(goalProgress({ ...base, progressMethod: 'manual', manualPercent: 40 }, [])).toBe(0.4);
    expect(goalProgress({ ...base, progressMethod: 'manual' }, [])).toBeNull();
  });
  it('numeric clamps current ÷ target to 0..1 and needs a target', () => {
    expect(
      goalProgress({ ...base, progressMethod: 'numeric', currentValue: 3, targetValue: 12 }, []),
    ).toBe(0.25);
    expect(
      goalProgress({ ...base, progressMethod: 'numeric', currentValue: 20, targetValue: 12 }, []),
    ).toBe(1);
    expect(goalProgress({ ...base, progressMethod: 'numeric', currentValue: 3 }, [])).toBeNull();
  });
  it('milestones count completed of total; none means no progress yet', () => {
    expect(
      goalProgress({ ...base, progressMethod: 'milestones' }, [
        { completedAt: 'x' },
        { completedAt: null },
      ]),
    ).toBe(0.5);
    expect(goalProgress({ ...base, progressMethod: 'milestones' }, [])).toBeNull();
  });
  it('a linked savings goal overrides the method', () => {
    expect(
      goalProgress(
        { ...base, progressMethod: 'manual', manualPercent: 10, savingsGoalId: 's' },
        [],
        0.6,
      ),
    ).toBe(0.6);
  });
});

describe('streak rules (SPEC §5.9) — extra cases', () => {
  it('pause in the middle plus rest days: neither breaks the streak', () => {
    // Mon/Wed/Fri habit; Wed 18th paused; done Mon 16, Fri 20, Mon 23, Wed 25.
    const h = habit({ frequencyType: 'weekdays', weekdays: bit(1, 3, 5) });
    const pauses = [{ startDate: '2026-11-18', endDate: '2026-11-18' }];
    expect(
      currentStreak(
        h,
        logs('2026-11-16', '2026-11-20', '2026-11-23', '2026-11-25'),
        pauses,
        '2026-11-26',
        1,
      ),
    ).toBe(4);
  });

  it('an open pause up to today keeps the streak frozen, not reset', () => {
    const h = habit();
    const pauses = [{ startDate: '2026-11-25', endDate: null }];
    expect(
      currentStreak(h, logs('2026-11-22', '2026-11-23', '2026-11-24'), pauses, '2026-11-28', 1),
    ).toBe(3);
  });

  it('week start changes which days form a week for N-per-week habits', () => {
    // Twice a week; done Sun 22 and Mon 23 Nov 2026.
    const h = habit({ frequencyType: 'times_per_week', timesPerWeek: 2, startDate: '2026-11-02' });
    const done = logs('2026-11-22', '2026-11-23');
    // Week starting Sunday: Sun 22 + Mon 23 are in the same week → target met.
    expect(currentStreak(h, done, [], '2026-11-24', 0)).toBe(1);
    // Week starting Monday: Sun 22 closes one week (1 of 2), Mon 23 starts the current one.
    expect(currentStreak(h, done, [], '2026-11-24', 1)).toBe(0);
  });

  it('the day boundary follows the time zone (a log right after local midnight counts for that day)', () => {
    const instant = new Date('2026-11-27T22:30:00Z'); // 28 Nov 01:30 in Minsk, still 27 Nov in London
    expect(localDay(instant, 'Europe/Minsk')).toBe('2026-11-28');
    expect(localDay(instant, 'Europe/London')).toBe('2026-11-27');
    const h = habit();
    const minskLog = logs('2026-11-26', '2026-11-27', localDay(instant, 'Europe/Minsk'));
    expect(currentStreak(h, minskLog, [], '2026-11-28', 1)).toBe(3);
    expect(longestStreak(h, minskLog, [], '2026-11-28', 1)).toBe(3);
  });

  it('a habit starting today has no streak until it is done', () => {
    const h = habit({ startDate: '2026-11-28' });
    expect(currentStreak(h, [], [], '2026-11-28', 1)).toBe(0);
    expect(currentStreak(h, logs('2026-11-28'), [], '2026-11-28', 1)).toBe(1);
  });
});

describe('habit statistics', () => {
  it('summarises week, month, overall and streaks', () => {
    const h = habit({ startDate: '2026-11-23' }); // Monday
    const s = habitStats(h, logs('2026-11-23', '2026-11-24', '2026-11-26'), [], '2026-11-26', 1);
    expect(s.week).toMatchObject({ completed: 3, scheduled: 4 });
    expect(s.month).toMatchObject({ completed: 3, scheduled: 4 });
    expect(s.current).toBe(1);
    expect(s.longest).toBe(2);
  });

  it('classifies heatmap days without ever calling a day failed', () => {
    const h = habit({
      trackingType: 'count',
      targetQuantity: 8,
      frequencyType: 'weekdays',
      weekdays: bit(1, 2, 3, 4, 5),
      startDate: '2026-11-02',
    });
    const grid = monthHeatmap(
      h,
      [
        { logDate: '2026-11-02', quantity: 8 },
        { logDate: '2026-11-03', quantity: 5 },
        { logDate: '2026-11-04', quantity: 2 },
      ],
      [{ startDate: '2026-11-10', endDate: '2026-11-11' }],
      '2026-11-15',
      '2026-11-12',
      1,
    );
    const cell = (day: string) => grid.flat().find((c) => c.day === day)!;
    expect(cell('2026-11-01')).toMatchObject({ state: 'before' });
    expect(cell('2026-11-02')).toMatchObject({ state: 'done', level: 3 });
    expect(cell('2026-11-03')).toMatchObject({ state: 'partial', level: 2 });
    expect(cell('2026-11-04')).toMatchObject({ state: 'partial', level: 1 });
    expect(cell('2026-11-05')).toMatchObject({ state: 'open', level: 0 });
    expect(cell('2026-11-08')).toMatchObject({ state: 'rest' }); // Sunday
    expect(cell('2026-11-10')).toMatchObject({ state: 'paused' });
    expect(cell('2026-11-20')).toMatchObject({ state: 'future' });
    expect(grid[0][0].day).toBe('2026-10-26');
  });

  it('builds the week grid from the first day of the week', () => {
    const cells = weekCells(habit(), logs('2026-11-24'), [], '2026-11-25', 1);
    expect(cells.map((c) => c.day)[0]).toBe('2026-11-23');
    expect(cells.find((c) => c.day === '2026-11-24')!.done).toBe(true);
    expect(cells.find((c) => c.day === '2026-11-27')!.future).toBe(true);
  });

  it('marks days before the start date as "before", never as rest days', () => {
    const cells = weekCells(habit({ startDate: '2026-11-28' }), [], [], '2026-11-28', 1);
    expect(cells.find((c) => c.day === '2026-11-27')).toMatchObject({
      before: true,
      scheduled: false,
    });
    expect(cells.find((c) => c.day === '2026-11-28')).toMatchObject({
      before: false,
      scheduled: true,
    });
  });
});

describe('pausing', () => {
  it('starts tomorrow when today is already done, so the streak is kept', () => {
    const h = habit();
    const done = logs('2026-11-27', '2026-11-28');
    const from = pauseStartDay(h, done, '2026-11-28');
    expect(from).toBe('2026-11-29');
    expect(currentStreak(h, done, [{ startDate: from, endDate: null }], '2026-11-28', 1)).toBe(2);
  });

  it('starts today when today is not done yet', () => {
    expect(pauseStartDay(habit(), logs('2026-11-27'), '2026-11-28')).toBe('2026-11-28');
    // a count habit below its target is not "done"
    const water = habit({ trackingType: 'count', targetQuantity: 8 });
    expect(pauseStartDay(water, [{ logDate: '2026-11-28', quantity: 3 }], '2026-11-28')).toBe(
      '2026-11-28',
    );
  });
});

describe('review periods', () => {
  it('day / week / month ranges respect the week start and month length', () => {
    expect(periodRange('day', '2026-11-28', 1)).toEqual({ from: '2026-11-28', to: '2026-11-28' });
    expect(periodRange('week', '2026-11-28', 1)).toEqual({ from: '2026-11-23', to: '2026-11-29' });
    expect(periodRange('week', '2026-11-28', 0)).toEqual({ from: '2026-11-22', to: '2026-11-28' });
    expect(periodRange('month', '2026-02-10', 1)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(shiftPeriod('month', '2026-01-31', -1)).toBe('2025-12-01');
    expect(shiftPeriod('week', '2026-11-28', -1)).toBe('2026-11-21');
  });

  it('averages mood and energy only from reflections that have them', () => {
    expect(
      moodSummary([
        { mood: 4, energy: 3 },
        { mood: 2, energy: null },
        { mood: null, energy: 5 },
      ]),
    ).toEqual({
      average: 3,
      count: 2,
      energy: 4,
    });
    expect(moodSummary([{ mood: null, energy: 2 }])).toBeNull();
  });

  it('combines habit rates and skips habits with nothing scheduled', () => {
    expect(
      combinedRate([{ completed: 3, scheduled: 4 }, null, { completed: 1, scheduled: 4 }]),
    ).toEqual({
      completed: 4,
      scheduled: 8,
      ratio: 0.5,
    });
    expect(combinedRate([null])).toBeNull();
  });
});
