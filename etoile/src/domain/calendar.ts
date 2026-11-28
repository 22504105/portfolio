import { addDays, compareDays, startOfWeek, type Day } from './dates';
import { fromWall, toWall } from './recurrence';

/**
 * Calendar geometry (SPEC §11.1). Pure functions: which days a month grid shows, which items cover a
 * day, and where timed items sit in a day column (overlaps side by side).
 */

/** Six weeks of days starting on the first `weekStart` on or before the 1st of the month. */
export function monthGrid(month: Day, weekStart: number): Day[][] {
  const first = `${month.slice(0, 7)}-01`;
  const start = startOfWeek(first, weekStart);
  return Array.from({ length: 6 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)),
  );
}

export function weekDays(day: Day, weekStart: number): Day[] {
  const start = startOfWeek(day, weekStart);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function addMonths(day: Day, n: number): Day {
  const [y, m] = day.split('-').map(Number);
  const total = m - 1 + n;
  const year = y + Math.floor(total / 12);
  const month0 = ((total % 12) + 12) % 12;
  return `${year}-${String(month0 + 1).padStart(2, '0')}-01`;
}

/** UTC bounds of a local day [start, end) in a zone. */
export function dayBounds(day: Day, timeZone: string): { start: number; end: number } {
  return {
    start: fromWall({ day, hour: 0, minute: 0 }, timeZone),
    end: fromWall({ day: addDays(day, 1), hour: 0, minute: 0 }, timeZone),
  };
}

export type Span = { startAt: string; endAt: string; allDay: boolean };

/**
 * Days a span covers. Timed: every local day it touches (an overnight 22:00–02:00 shows on both
 * days; ending exactly at midnight does not spill into the next day). All-day: stored as UTC
 * midnights, end exclusive.
 */
export function spanDays(span: Span, timeZone: string): Day[] {
  if (span.allDay) {
    const first = span.startAt.slice(0, 10);
    const lastExclusive = span.endAt.slice(0, 10);
    const days: Day[] = [];
    for (let d = first; compareDays(d, lastExclusive) < 0 && days.length < 366; d = addDays(d, 1)) {
      days.push(d);
    }
    return days.length ? days : [first];
  }
  const start = Date.parse(span.startAt);
  const end = Math.max(start, Date.parse(span.endAt));
  const first = toWall(start, timeZone).day;
  const last = end > start ? toWall(end - 1, timeZone).day : first;
  const days: Day[] = [];
  for (let d = first; compareDays(d, last) <= 0 && days.length < 366; d = addDays(d, 1)) {
    days.push(d);
  }
  return days;
}

export function coversDay(span: Span, day: Day, timeZone: string): boolean {
  return spanDays(span, timeZone).includes(day);
}

export type TimedItem = { key: string; startAt: string; endAt: string };

export type PlacedItem<T extends TimedItem> = {
  item: T;
  /** Minutes from the top of the visible grid. */
  top: number;
  /** Minutes of height (at least `minMinutes`). */
  height: number;
  column: number;
  columns: number;
  /** Starts before the visible window (overnight / earlier than planner start). */
  continuesBefore: boolean;
  continuesAfter: boolean;
};

/**
 * Places timed items of one day in a grid that shows `gridStart`–`gridEnd` minutes of the local day.
 * Items are clipped to the day and the grid; overlapping items share the width side by side
 * (classic interval-graph colouring: each cluster of overlapping items gets as many columns as it
 * needs at its widest point).
 */
export function layoutDay<T extends TimedItem>(
  items: readonly T[],
  day: Day,
  timeZone: string,
  gridStart: number,
  gridEnd: number,
  minMinutes = 20,
): PlacedItem<T>[] {
  const { start: dayStart } = dayBounds(day, timeZone);
  const minuteOf = (ms: number) => {
    // Minutes since local midnight, measured on the wall clock (DST days have 23 or 25 hours).
    const wall = toWall(ms, timeZone);
    if (compareDays(wall.day, day) < 0) return -Infinity;
    if (compareDays(wall.day, day) > 0) return Infinity;
    return wall.hour * 60 + wall.minute;
  };

  type Box = { item: T; start: number; end: number; before: boolean; after: boolean };
  const boxes: Box[] = [];
  for (const item of items) {
    const s = Date.parse(item.startAt);
    const e = Math.max(s, Date.parse(item.endAt));
    let start = s < dayStart ? 0 : minuteOf(s);
    let end = minuteOf(e === s ? e : e - 1) + (e === s ? 0 : 1);
    if (!Number.isFinite(start)) start = start < 0 ? 0 : 24 * 60;
    if (!Number.isFinite(end)) end = end < 0 ? 0 : 24 * 60;
    const before = start < gridStart || s < dayStart;
    const after = end > gridEnd;
    start = Math.max(start, gridStart);
    end = Math.min(end, gridEnd);
    if (end < start || start >= gridEnd || (end === start && end <= gridStart && s !== e)) continue;
    boxes.push({ item, start, end: Math.max(end, start), before, after });
  }
  boxes.sort((a, b) => a.start - b.start || b.end - a.end);

  const placed: PlacedItem<T>[] = [];
  let cluster: { box: Box; column: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const columns = cluster.reduce((max, c) => Math.max(max, c.column + 1), 0);
    for (const { box, column } of cluster) {
      placed.push({
        item: box.item,
        top: box.start - gridStart,
        height: Math.max(minMinutes, box.end - box.start),
        column,
        columns,
        continuesBefore: box.before,
        continuesAfter: box.after,
      });
    }
    cluster = [];
  };

  for (const box of boxes) {
    // Visual end includes the minimum height, so tiny items do not overlap their neighbours.
    const visualEnd = Math.max(box.end, box.start + minMinutes);
    if (cluster.length && box.start >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    const used = new Set(
      cluster
        .filter((c) => Math.max(c.box.end, c.box.start + minMinutes) > box.start)
        .map((c) => c.column),
    );
    let column = 0;
    while (used.has(column)) column++;
    cluster.push({ box, column });
    clusterEnd = Math.max(clusterEnd, visualEnd);
  }
  if (cluster.length) flush();
  return placed;
}

/** Minutes since midnight of "now" in a zone, if `day` is today there; otherwise null. */
export function nowMinute(day: Day, now: Date, timeZone: string): number | null {
  const wall = toWall(now.getTime(), timeZone);
  return wall.day === day ? wall.hour * 60 + wall.minute : null;
}
