import { localDay } from '@/domain/dates';
import { categorySeeds, INTERESTS, plannerHourOptions } from '@/domain/onboarding';
import {
  addMinutesIso,
  formatClock,
  hhmmToMinutes,
  isHhmm,
  isoToHhmm,
  localToIso,
  setWorkingTimeZone,
  minutesToHhmm,
} from '@/domain/time';
import { arrangeTodayTasks, nextSortOrder, quantityStep, stepQuantity } from '@/domain/today';
import { hasWeekday, toggleWeekday, weekdayOrder, WORKDAYS_MASK } from '@/domain/weekdays';

describe('time helpers', () => {
  it('round-trips a local day + time through UTC', () => {
    const iso = localToIso('2026-11-28', '14:30');
    expect(iso).toMatch(/Z$/);
    expect(isoToHhmm(iso)).toBe('14:30');
    const local = new Date(iso);
    expect([local.getFullYear(), local.getMonth(), local.getDate()]).toEqual([2026, 10, 28]);
  });

  it('uses a pinned time zone for clock times when one is set', () => {
    expect(localToIso('2026-11-28', '14:30', 'Asia/Tokyo')).toBe('2026-11-28T05:30:00.000Z');
    expect(isoToHhmm('2026-11-28T05:30:00.000Z', 'Asia/Tokyo')).toBe('14:30');
    expect(isoToHhmm('2026-11-28T05:30:00.000Z', 'America/New_York')).toBe('00:30');
    setWorkingTimeZone('Europe/Minsk');
    try {
      expect(localToIso('2026-11-28', '09:00')).toBe('2026-11-28T06:00:00.000Z');
      expect(isoToHhmm('2026-11-28T06:00:00.000Z')).toBe('09:00');
    } finally {
      setWorkingTimeZone(null);
    }
  });

  it('rejects invalid days and times', () => {
    expect(() => localToIso('2026-02-30', '10:00')).toThrow(RangeError);
    expect(() => localToIso('2026-02-10', '24:00')).toThrow(RangeError);
    expect(isHhmm('09:05')).toBe(true);
    expect(isHhmm('9:05')).toBe(false);
  });

  it('adds minutes and converts HH:MM to minutes and back', () => {
    expect(addMinutesIso('2026-11-28T10:00:00.000Z', 45)).toBe('2026-11-28T10:45:00.000Z');
    expect(hhmmToMinutes('06:30')).toBe(390);
    expect(minutesToHhmm(390)).toBe('06:30');
    expect(() => minutesToHhmm(1440)).toThrow(RangeError);
  });

  it('formats 24-hour and 12-hour clocks', () => {
    expect(formatClock('14:30', '24h', 'en-GB')).toBe('14:30');
    expect(formatClock('14:30', '12h', 'en-GB').replace(/\s/g, ' ').toLowerCase()).toBe('2:30 pm');
    expect(formatClock('09:05', '24h', 'ru-RU')).toBe('09:05');
  });
});

describe('arrangeTodayTasks', () => {
  const base = { sortOrder: 0, createdAt: '2026-11-28T08:00:00.000Z' };
  const tasks = [
    {
      ...base,
      id: 'late',
      date: '2026-11-28',
      startAt: '2026-11-28T15:00:00.000Z',
      status: 'todo' as const,
    },
    {
      ...base,
      id: 'early',
      date: '2026-11-28',
      startAt: '2026-11-28T09:00:00.000Z',
      status: 'completed' as const,
    },
    { ...base, id: 'b', date: '2026-11-28', startAt: null, status: 'todo' as const, sortOrder: 2 },
    {
      ...base,
      id: 'a',
      date: '2026-11-28',
      startAt: null,
      status: 'completed' as const,
      sortOrder: 1,
    },
    { ...base, id: 'cancelled', date: '2026-11-28', startAt: null, status: 'cancelled' as const },
    { ...base, id: 'tomorrow', date: '2026-11-29', startAt: null, status: 'todo' as const },
    { ...base, id: 'inbox', date: null, startAt: null, status: 'todo' as const },
  ];

  it('puts timed tasks in Schedule by time and untimed tasks in Tasks by manual order', () => {
    const { schedule, tasks: untimed } = arrangeTodayTasks('2026-11-28', tasks);
    expect(schedule.map((t) => t.id)).toEqual(['early', 'late']);
    expect(untimed.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('never shows cancelled, other days or inbox tasks', () => {
    const { schedule, tasks: untimed } = arrangeTodayTasks('2026-11-28', tasks);
    const ids = [...schedule, ...untimed].map((t) => t.id);
    expect(ids).not.toContain('cancelled');
    expect(ids).not.toContain('tomorrow');
    expect(ids).not.toContain('inbox');
  });

  it('appends new tasks at the end', () => {
    expect(nextSortOrder([])).toBe(0);
    expect(nextSortOrder([{ sortOrder: 3 }, { sortOrder: 1 }])).toBe(4);
  });
});

describe('habit quantity stepper', () => {
  it('steps by 1 for counts and 5 minutes for durations, clamped to 0..100000', () => {
    expect(quantityStep('count')).toBe(1);
    expect(quantityStep('duration')).toBe(5);
    expect(stepQuantity(0, -1)).toBe(0);
    expect(stepQuantity(3, 5)).toBe(8);
    expect(stepQuantity(99_999, 5)).toBe(100_000);
  });
});

describe('onboarding categories', () => {
  it('creates project, idea and task categories for chosen interests in screen order', () => {
    const seeds = categorySeeds(['wellness', 'university', 'nonsense', 'wellness']);
    const projects = seeds.filter((s) => s.scope === 'project');
    expect(projects.map((s) => s.key)).toEqual(['university', 'wellness']);
    expect(projects.map((s) => s.sortOrder)).toEqual([0, 1]);
    expect(seeds.filter((s) => s.scope === 'idea')).toHaveLength(2);
    expect(seeds.filter((s) => s.scope === 'task')).toHaveLength(2);
  });

  it('always adds the five habit categories, even with no interests', () => {
    const seeds = categorySeeds([]);
    expect(seeds.map((s) => s.key)).toEqual([
      'wellness',
      'study',
      'creative',
      'health',
      'personal',
    ]);
    expect(seeds.every((s) => s.scope === 'habit')).toBe(true);
  });

  it('lists the ten interests from SPEC §9.1 and 24 planner hours', () => {
    expect(INTERESTS).toHaveLength(10);
    expect(plannerHourOptions()[6]).toBe('06:00');
    expect(plannerHourOptions()).toHaveLength(24);
  });
});

describe('weekday mask helpers', () => {
  it('orders the week from the chosen first day', () => {
    expect(weekdayOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(weekdayOrder(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('toggles single days', () => {
    expect(hasWeekday(WORKDAYS_MASK, 1)).toBe(true);
    expect(hasWeekday(WORKDAYS_MASK, 0)).toBe(false);
    const withSunday = toggleWeekday(WORKDAYS_MASK, 0);
    expect(hasWeekday(withSunday, 0)).toBe(true);
    expect(toggleWeekday(withSunday, 0)).toBe(WORKDAYS_MASK);
  });
});

describe('working time zone', () => {
  it('makes localDay follow a pinned zone by default', () => {
    const at = new Date('2026-11-28T23:30:00.000Z');
    setWorkingTimeZone('Asia/Tokyo');
    try {
      expect(localDay(at)).toBe('2026-11-29');
    } finally {
      setWorkingTimeZone(null);
    }
    expect(localDay(at, 'America/New_York')).toBe('2026-11-28');
  });
});
