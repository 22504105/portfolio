import { layoutDay, monthGrid, spanDays, weekDays, addMonths } from '@/domain/calendar';
import {
  expandEvent,
  fromWall,
  nextTaskOccurrence,
  occurrenceDays,
  parseRRule,
  splitSeries,
  toRRule,
  toWall,
  type EventLike,
  type ExceptionLike,
  type RecurrenceSpec,
} from '@/domain/recurrence';
import { changedSortOrders, moveItem, rescheduleFields } from '@/domain/tasks';
import { localToIso } from '@/domain/time';

const BERLIN = 'Europe/Berlin';
const NY = 'America/New_York';

const event = (over: Partial<EventLike>): EventLike => ({
  id: 'e1',
  title: 'Lecture',
  description: null,
  location: null,
  allDay: false,
  startAt: '2026-03-23T08:00:00.000Z', // Monday 09:00 Berlin (winter time)
  endAt: '2026-03-23T09:00:00.000Z',
  timezone: BERLIN,
  categoryId: null,
  color: null,
  rrule: null,
  ...over,
});

const take = (spec: RecurrenceSpec, start: string, n: number) => {
  const out: string[] = [];
  for (const d of occurrenceDays(spec, start)) {
    out.push(d);
    if (out.length === n) break;
  }
  return out;
};

const spec = (over: Partial<RecurrenceSpec>): RecurrenceSpec => ({
  freq: 'daily',
  interval: 1,
  byWeekday: [],
  byMonthDay: null,
  end: { type: 'never' },
  ...over,
});

describe('RRULE subset', () => {
  it('round-trips every supported field', () => {
    const rules = [
      'FREQ=DAILY',
      'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR',
      'FREQ=MONTHLY;BYMONTHDAY=31;COUNT=5',
      'FREQ=YEARLY;UNTIL=20301231',
    ];
    for (const r of rules) expect(toRRule(parseRRule(r)!)).toBe(r);
  });

  it('orders weekdays Monday first and rejects unsupported rules', () => {
    expect(toRRule(spec({ freq: 'weekly', byWeekday: [0, 3, 1] }))).toBe(
      'FREQ=WEEKLY;BYDAY=MO,WE,SU',
    );
    expect(parseRRule('FREQ=HOURLY')).toBeNull();
    expect(parseRRule('FREQ=DAILY;COUNT=2;UNTIL=20300101')).toBeNull();
    expect(parseRRule('FREQ=MONTHLY;BYSETPOS=-1')).toBeNull();
    expect(parseRRule(null)).toBeNull();
  });
});

describe('occurrence dates', () => {
  it('daily every 2 days with a count', () => {
    expect(take(spec({ interval: 2, end: { type: 'count', count: 3 } }), '2026-01-30', 10)).toEqual(
      ['2026-01-30', '2026-02-01', '2026-02-03'],
    );
  });

  it('weekly on several weekdays every second week, never before the start', () => {
    // 2026-03-25 is a Wednesday.
    expect(
      take(spec({ freq: 'weekly', interval: 2, byWeekday: [1, 3, 5] }), '2026-03-25', 5),
    ).toEqual(['2026-03-25', '2026-03-27', '2026-04-06', '2026-04-08', '2026-04-10']);
  });

  it('monthly on the 31st skips short months; yearly on 29 Feb skips non-leap years', () => {
    expect(take(spec({ freq: 'monthly' }), '2026-01-31', 3)).toEqual([
      '2026-01-31',
      '2026-03-31',
      '2026-05-31',
    ]);
    expect(take(spec({ freq: 'yearly' }), '2028-02-29', 2)).toEqual(['2028-02-29', '2032-02-29']);
  });

  it('UNTIL is inclusive', () => {
    expect(take(spec({ end: { type: 'until', until: '2026-01-03' } }), '2026-01-01', 10)).toEqual([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
    ]);
  });
});

describe('expandEvent', () => {
  it('keeps a weekly 09:00 event at 09:00 local across the spring DST change', () => {
    const weekly = event({ rrule: 'FREQ=WEEKLY' });
    const occ = expandEvent(weekly, [], '2026-03-20T00:00:00Z', '2026-04-10T00:00:00Z');
    expect(occ.map((o) => o.startAt)).toEqual([
      '2026-03-23T08:00:00.000Z', // UTC+1
      '2026-03-30T07:00:00.000Z', // UTC+2 after 29 March
      '2026-04-06T07:00:00.000Z',
    ]);
    expect(occ.every((o) => toWall(o.startAt, BERLIN).hour === 9)).toBe(true);
    expect(occ.every((o) => Date.parse(o.endAt) - Date.parse(o.startAt) === 3_600_000)).toBe(true);
  });

  it('keeps local time across the autumn change in another zone', () => {
    const start = fromWall({ day: '2026-10-31', hour: 18, minute: 30 }, NY);
    const daily = event({
      timezone: NY,
      startAt: new Date(start).toISOString(),
      endAt: new Date(start + 30 * 60_000).toISOString(),
      rrule: 'FREQ=DAILY;COUNT=3',
    });
    const occ = expandEvent(daily, [], '2026-10-30T00:00:00Z', '2026-11-10T00:00:00Z');
    expect(occ).toHaveLength(3);
    expect(occ.map((o) => toWall(o.startAt, NY).hour)).toEqual([18, 18, 18]);
    // 1 November 2026 is the change: the UTC hour moves by one.
    expect(new Date(occ[0].startAt).getUTCHours()).toBe(22);
    expect(new Date(occ[2].startAt).getUTCHours()).toBe(23);
  });

  it('applies cancelled and modified exceptions, including one moved into the range', () => {
    const weekly = event({ rrule: 'FREQ=WEEKLY;COUNT=4' });
    const exceptions: ExceptionLike[] = [
      {
        id: 'x1',
        eventId: 'e1',
        originalStartAt: '2026-03-30T07:00:00.000Z',
        isCancelled: true,
        title: null,
        startAt: null,
        endAt: null,
        location: null,
        description: null,
      },
      {
        id: 'x2',
        eventId: 'e1',
        originalStartAt: '2026-04-13T07:00:00.000Z',
        isCancelled: false,
        title: 'Moved lecture',
        startAt: '2026-04-09T12:00:00.000Z',
        endAt: '2026-04-09T13:00:00.000Z',
        location: 'Room 4',
        description: null,
      },
    ];
    // Range covers 6–12 April only; the 13 April occurrence was moved to 9 April.
    const occ = expandEvent(weekly, exceptions, '2026-04-06T00:00:00Z', '2026-04-12T00:00:00Z');
    expect(occ.map((o) => [o.title, o.startAt])).toEqual([
      ['Lecture', '2026-04-06T07:00:00.000Z'],
      ['Moved lecture', '2026-04-09T12:00:00.000Z'],
    ]);
    const all = expandEvent(weekly, exceptions, '2026-03-01T00:00:00Z', '2026-05-01T00:00:00Z');
    expect(all.map((o) => o.originalStartAt)).not.toContain('2026-03-30T07:00:00.000Z');
    expect(all).toHaveLength(3);
  });

  it('returns a non-recurring event only when it overlaps the range', () => {
    expect(expandEvent(event({}), [], '2026-03-23T08:30:00Z', '2026-03-24T00:00:00Z')).toHaveLength(
      1,
    );
    expect(expandEvent(event({}), [], '2026-03-23T09:00:00Z', '2026-03-24T00:00:00Z')).toHaveLength(
      0,
    );
  });

  it('expands all-day events on plain dates', () => {
    const allDay = event({
      allDay: true,
      startAt: '2026-03-28T00:00:00.000Z',
      endAt: '2026-03-29T00:00:00.000Z',
      rrule: 'FREQ=DAILY;COUNT=3',
    });
    const occ = expandEvent(allDay, [], '2026-03-01T00:00:00Z', '2026-04-01T00:00:00Z');
    expect(occ.map((o) => o.startAt.slice(0, 10))).toEqual([
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
    ]);
  });
});

describe('splitSeries (this and following)', () => {
  it('ends the old series the day before and keeps the rule for the new one', () => {
    const weekly = event({ rrule: 'FREQ=WEEKLY' });
    expect(splitSeries(weekly, '2026-04-06T07:00:00.000Z')).toEqual({
      oldRrule: 'FREQ=WEEKLY;UNTIL=20260405',
      newRrule: 'FREQ=WEEKLY',
    });
  });

  it('splits a COUNT between the two series', () => {
    const counted = event({ rrule: 'FREQ=WEEKLY;COUNT=5' });
    expect(splitSeries(counted, '2026-04-06T07:00:00.000Z')).toEqual({
      oldRrule: 'FREQ=WEEKLY;COUNT=2',
      newRrule: 'FREQ=WEEKLY;COUNT=3',
    });
  });

  it('returns null for the first occurrence (edit all instead)', () => {
    expect(splitSeries(event({ rrule: 'FREQ=WEEKLY' }), '2026-03-23T08:00:00.000Z')).toBeNull();
  });
});

describe('nextTaskOccurrence', () => {
  it('daily, weekly with weekdays and every second week', () => {
    expect(nextTaskOccurrence('FREQ=DAILY;INTERVAL=3', '2026-11-28')?.date).toBe('2026-12-01');
    // 2026-11-27 is a Friday → next Monday / Wednesday pattern.
    expect(nextTaskOccurrence('FREQ=WEEKLY;BYDAY=MO,WE', '2026-11-25')?.date).toBe('2026-11-30');
    expect(nextTaskOccurrence('FREQ=WEEKLY;BYDAY=MO,WE', '2026-11-23')?.date).toBe('2026-11-25');
    expect(nextTaskOccurrence('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO', '2026-11-23')?.date).toBe(
      '2026-12-07',
    );
  });

  it('monthly clamps to the month end and returns to the anchor day', () => {
    const first = nextTaskOccurrence('FREQ=MONTHLY;BYMONTHDAY=31', '2026-01-31')!;
    expect(first.date).toBe('2026-02-28');
    expect(nextTaskOccurrence(first.rrule, first.date)?.date).toBe('2026-03-31');
  });

  it('counts down COUNT and stops at UNTIL', () => {
    expect(nextTaskOccurrence('FREQ=DAILY;COUNT=3', '2026-11-28')).toEqual({
      date: '2026-11-29',
      rrule: 'FREQ=DAILY;COUNT=2',
    });
    expect(nextTaskOccurrence('FREQ=DAILY;COUNT=1', '2026-11-28')).toBeNull();
    expect(nextTaskOccurrence('FREQ=DAILY;UNTIL=20261128', '2026-11-28')).toBeNull();
  });
});

describe('calendar geometry', () => {
  it('builds a six-week month grid from the week start', () => {
    const grid = monthGrid('2026-11-15', 1);
    expect(grid).toHaveLength(6);
    expect(grid[0][0]).toBe('2026-10-26'); // Monday before 1 November (a Sunday)
    expect(monthGrid('2026-11-15', 0)[0][0]).toBe('2026-11-01');
    expect(weekDays('2026-11-28', 1)[0]).toBe('2026-11-23');
    expect(addMonths('2026-01-31', -1)).toBe('2025-12-01');
  });

  it('shows overnight events on both days, but not a midnight end on the next day', () => {
    const overnight = {
      startAt: fromWallIso('2026-11-28', 22, 0),
      endAt: fromWallIso('2026-11-29', 2, 0),
      allDay: false,
    };
    expect(spanDays(overnight, BERLIN)).toEqual(['2026-11-28', '2026-11-29']);
    const toMidnight = { ...overnight, endAt: fromWallIso('2026-11-29', 0, 0) };
    expect(spanDays(toMidnight, BERLIN)).toEqual(['2026-11-28']);
    expect(
      spanDays(
        { startAt: '2026-11-28T00:00:00.000Z', endAt: '2026-12-01T00:00:00.000Z', allDay: true },
        BERLIN,
      ),
    ).toEqual(['2026-11-28', '2026-11-29', '2026-11-30']);
  });

  it('places overlapping items side by side and clips overnight items to the day', () => {
    const item = (
      key: string,
      day: string,
      h1: number,
      m1: number,
      h2: number,
      m2: number,
      day2 = day,
    ) => ({
      key,
      startAt: fromWallIso(day, h1, m1),
      endAt: fromWallIso(day2, h2, m2),
    });
    const placed = layoutDay(
      [
        item('a', '2026-11-28', 9, 0, 10, 0),
        item('b', '2026-11-28', 9, 30, 11, 0),
        item('c', '2026-11-28', 12, 0, 12, 5),
        item('night', '2026-11-27', 23, 0, 7, 0, '2026-11-28'),
      ],
      '2026-11-28',
      BERLIN,
      6 * 60,
      23 * 60,
    );
    const byKey = Object.fromEntries(placed.map((p) => [p.item.key, p]));
    expect([byKey.a.column, byKey.b.column, byKey.a.columns, byKey.b.columns]).toEqual([
      0, 1, 2, 2,
    ]);
    expect(byKey.a.top).toBe(3 * 60);
    expect(byKey.c).toMatchObject({ columns: 1, height: 20 }); // minimum height
    expect(byKey.night).toMatchObject({ top: 0, height: 60, continuesBefore: true });
  });
});

function fromWallIso(day: string, hour: number, minute: number) {
  return new Date(fromWall({ day, hour, minute }, BERLIN)).toISOString();
}

describe('task planner rules', () => {
  it('reschedules a timed task keeping its local time and length; inbox drops the time', () => {
    const startAt = localToIso('2026-11-28', '14:00');
    const endAt = localToIso('2026-11-28', '14:45');
    const moved = rescheduleFields({ date: '2026-11-28', startAt, endAt }, '2026-12-03');
    expect(moved.date).toBe('2026-12-03');
    expect(new Date(moved.startAt!).getHours()).toBe(14);
    expect(Date.parse(moved.endAt!) - Date.parse(moved.startAt!)).toBe(45 * 60_000);
    expect(rescheduleFields({ date: '2026-11-28', startAt, endAt }, null)).toEqual({
      date: null,
      startAt: null,
      endAt: null,
    });
  });

  it('moves an item in a list and reports only changed sort orders', () => {
    const rows = ['a', 'b', 'c', 'd'].map((id, sortOrder) => ({ id, sortOrder }));
    const moved = moveItem(rows, 3, 1);
    expect(moved.map((r) => r.id)).toEqual(['a', 'd', 'b', 'c']);
    expect(changedSortOrders(moved)).toEqual([
      { id: 'd', sortOrder: 1 },
      { id: 'b', sortOrder: 2 },
      { id: 'c', sortOrder: 3 },
    ]);
    expect(moveItem(rows, 0, 9)).toEqual(rows);
  });
});
