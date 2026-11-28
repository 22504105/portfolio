import { TZDate } from '@date-fns/tz';

import { addDays, compareDays, isDay, startOfWeek, weekday, type Day } from './dates';

/**
 * Recurrence (SPEC §5.5, §11.2). ÉTOILE stores an RRULE string, but only a well-defined subset that
 * the event and task forms can produce:
 *
 *   FREQ=DAILY|WEEKLY|MONTHLY|YEARLY ; INTERVAL=n ; BYDAY=MO,TU,… (weekly) ; BYMONTHDAY=d (monthly,
 *   tasks) ; COUNT=n | UNTIL=YYYYMMDD
 *
 * UNTIL is a local calendar date (inclusive) in the event's time zone. Expansion runs on wall-clock
 * dates and times in that zone and converts each occurrence to UTC separately, so a weekly 09:00
 * event stays at 09:00 across daylight-saving changes. Occurrences are computed for the visible
 * range only — never stored.
 */

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type RecurrenceEnd =
  { type: 'never' } | { type: 'until'; until: Day } | { type: 'count'; count: number };

export type RecurrenceSpec = {
  freq: Frequency;
  interval: number;
  /** JS weekdays (0 = Sunday … 6 = Saturday), weekly only; empty = the start's weekday. */
  byWeekday: number[];
  /** Day of month for monthly task series (keeps "the 31st" when a month is shorter). */
  byMonthDay: number | null;
  end: RecurrenceEnd;
};

const FREQ_CODE: Record<Frequency, string> = {
  daily: 'DAILY',
  weekly: 'WEEKLY',
  monthly: 'MONTHLY',
  yearly: 'YEARLY',
};
const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function toRRule(spec: RecurrenceSpec): string {
  const parts = [`FREQ=${FREQ_CODE[spec.freq]}`];
  if (spec.interval > 1) parts.push(`INTERVAL=${spec.interval}`);
  if (spec.freq === 'weekly' && spec.byWeekday.length) {
    const days = [...new Set(spec.byWeekday)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    parts.push(`BYDAY=${days.map((d) => DAY_CODES[d]).join(',')}`);
  }
  if (spec.freq === 'monthly' && spec.byMonthDay) parts.push(`BYMONTHDAY=${spec.byMonthDay}`);
  if (spec.end.type === 'count') parts.push(`COUNT=${spec.end.count}`);
  if (spec.end.type === 'until') parts.push(`UNTIL=${spec.end.until.replaceAll('-', '')}`);
  return parts.join(';');
}

/** Parses the supported subset; anything else returns null (shown as "does not repeat"). */
export function parseRRule(rrule: string | null | undefined): RecurrenceSpec | null {
  if (!rrule) return null;
  const fields = new Map<string, string>();
  for (const part of rrule.replace(/^RRULE:/, '').split(';')) {
    const [key, value] = part.split('=');
    if (!key || value === undefined) return null;
    fields.set(key.toUpperCase(), value.toUpperCase());
  }
  const freq = (Object.keys(FREQ_CODE) as Frequency[]).find(
    (f) => FREQ_CODE[f] === fields.get('FREQ'),
  );
  if (!freq) return null;
  const interval = Number(fields.get('INTERVAL') ?? '1');
  if (!Number.isInteger(interval) || interval < 1 || interval > 999) return null;

  let byWeekday: number[] = [];
  if (fields.has('BYDAY')) {
    byWeekday = fields
      .get('BYDAY')!
      .split(',')
      .map((c) => DAY_CODES.indexOf(c));
    if (byWeekday.some((d) => d < 0)) return null;
  }
  let byMonthDay: number | null = null;
  if (fields.has('BYMONTHDAY')) {
    byMonthDay = Number(fields.get('BYMONTHDAY'));
    if (!Number.isInteger(byMonthDay) || byMonthDay < 1 || byMonthDay > 31) return null;
  }

  let end: RecurrenceEnd = { type: 'never' };
  if (fields.has('COUNT') && fields.has('UNTIL')) return null;
  if (fields.has('COUNT')) {
    const count = Number(fields.get('COUNT'));
    if (!Number.isInteger(count) || count < 1) return null;
    end = { type: 'count', count };
  } else if (fields.has('UNTIL')) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(fields.get('UNTIL')!);
    const until = m ? `${m[1]}-${m[2]}-${m[3]}` : '';
    if (!isDay(until)) return null;
    end = { type: 'until', until };
  }
  for (const key of fields.keys()) {
    if (!['FREQ', 'INTERVAL', 'BYDAY', 'BYMONTHDAY', 'COUNT', 'UNTIL', 'WKST'].includes(key)) {
      return null;
    }
  }
  return { freq, interval, byWeekday, byMonthDay, end };
}

/* ------------------------------------------------------------------------------------------- */
/* Wall-clock helpers                                                                           */
/* ------------------------------------------------------------------------------------------- */

export type WallTime = { day: Day; hour: number; minute: number };

/** The wall-clock date and time of a UTC instant in an IANA zone. */
export function toWall(isoOrMs: string | number, timeZone: string): WallTime {
  const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  const d = new TZDate(ms, timeZone);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
  return { day, hour: d.getHours(), minute: d.getMinutes() };
}

/**
 * Wall-clock date and time in a zone → UTC milliseconds. A time inside a spring-forward gap moves
 * forward by the gap (02:30 → 03:30), the usual calendar behaviour.
 */
export function fromWall(wall: WallTime, timeZone: string): number {
  const [y, m, d] = wall.day.split('-').map(Number);
  return new TZDate(y, m - 1, d, wall.hour, wall.minute, 0, timeZone).getTime();
}

function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

function makeDay(year: number, month0: number, date: number): Day {
  return `${year}-${String(month0 + 1).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------------------------------- */
/* Date sequences                                                                               */
/* ------------------------------------------------------------------------------------------- */

/**
 * Lazily yields the occurrence dates of a series starting on `start` (inclusive), in order,
 * honouring INTERVAL, BYDAY and COUNT/UNTIL. Months without the start's day (31st, 29 Feb) are
 * skipped, as in RFC 5545.
 */
export function* occurrenceDays(spec: RecurrenceSpec, start: Day): Generator<Day> {
  let emitted = 0;
  const limitReached = (d: Day) =>
    (spec.end.type === 'count' && emitted >= spec.end.count) ||
    (spec.end.type === 'until' && compareDays(d, spec.end.until) > 0);
  const [sy, sm, sd] = start.split('-').map(Number);

  // Hard cap so a malformed rule can never loop forever (≈ 270 years of daily occurrences).
  for (let step = 0; step < 100_000; step++) {
    let candidates: Day[];
    switch (spec.freq) {
      case 'daily':
        candidates = [addDays(start, step * spec.interval)];
        break;
      case 'weekly': {
        // Weeks start on Monday (RFC 5545 default WKST=MO).
        const week = addDays(startOfWeek(start, 1), step * 7 * spec.interval);
        const days = spec.byWeekday.length ? spec.byWeekday : [weekday(start)];
        candidates = [...new Set(days)]
          .map((d) => addDays(week, (d + 6) % 7))
          .sort()
          .filter((d) => compareDays(d, start) >= 0);
        break;
      }
      case 'monthly': {
        const total = sm - 1 + step * spec.interval;
        const year = sy + Math.floor(total / 12);
        const month0 = total % 12;
        candidates = sd <= daysInMonth(year, month0) ? [makeDay(year, month0, sd)] : [];
        break;
      }
      case 'yearly': {
        const year = sy + step * spec.interval;
        candidates = sd <= daysInMonth(year, sm - 1) ? [makeDay(year, sm - 1, sd)] : [];
        break;
      }
    }
    for (const d of candidates) {
      if (limitReached(d)) return;
      emitted++;
      yield d;
    }
  }
}

/* ------------------------------------------------------------------------------------------- */
/* Events                                                                                       */
/* ------------------------------------------------------------------------------------------- */

export type EventLike = {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  allDay: boolean;
  startAt: string;
  endAt: string;
  timezone: string;
  categoryId: string | null;
  color: string | null;
  rrule: string | null;
};

export type ExceptionLike = {
  id: string;
  eventId: string;
  originalStartAt: string;
  isCancelled: boolean;
  title: string | null;
  startAt: string | null;
  endAt: string | null;
  location: string | null;
  description: string | null;
};

export type Occurrence = {
  /** Stable key: event id + original start. */
  key: string;
  eventId: string;
  originalStartAt: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  title: string;
  location: string | null;
  description: string | null;
  categoryId: string | null;
  color: string | null;
  recurring: boolean;
  exceptionId: string | null;
};

const iso = (ms: number) => new Date(ms).toISOString();
const normalize = (value: string) => iso(Date.parse(value));

/** Zone used to expand an event: all-day events live on plain dates (stored as UTC midnights). */
function expansionZone(event: EventLike): string {
  return event.allDay ? 'UTC' : event.timezone;
}

/**
 * Occurrences of one event overlapping [fromIso, toIso). Cancelled exceptions are removed,
 * modified ones replace the generated occurrence — also when the modification moved it into the
 * range from outside.
 */
export function expandEvent(
  event: EventLike,
  exceptions: readonly ExceptionLike[],
  fromIso: string,
  toIso: string,
): Occurrence[] {
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  const startMs = Date.parse(event.startAt);
  const duration = Math.max(0, Date.parse(event.endAt) - startMs);
  const spec = parseRRule(event.rrule);

  const base = (originalMs: number): Occurrence => ({
    key: `${event.id}:${iso(originalMs)}`,
    eventId: event.id,
    originalStartAt: iso(originalMs),
    startAt: iso(originalMs),
    endAt: iso(originalMs + duration),
    allDay: event.allDay,
    title: event.title,
    location: event.location,
    description: event.description,
    categoryId: event.categoryId,
    color: event.color,
    recurring: spec !== null,
    exceptionId: null,
  });

  const overlaps = (o: Occurrence) =>
    Date.parse(o.startAt) < to &&
    (Date.parse(o.endAt) > from || (o.startAt === o.endAt && Date.parse(o.startAt) >= from));

  if (!spec) {
    const single = base(startMs);
    return overlaps(single) ? [single] : [];
  }

  const byOriginal = new Map(exceptions.map((e) => [normalize(e.originalStartAt), e]));
  const apply = (o: Occurrence): Occurrence | null => {
    const ex = byOriginal.get(o.originalStartAt);
    if (!ex) return o;
    if (ex.isCancelled) return null;
    return {
      ...o,
      title: ex.title ?? o.title,
      location: ex.location ?? o.location,
      description: ex.description ?? o.description,
      startAt: ex.startAt ? normalize(ex.startAt) : o.startAt,
      endAt: ex.endAt ? normalize(ex.endAt) : o.endAt,
      exceptionId: ex.id,
    };
  };

  const zone = expansionZone(event);
  const startWall = toWall(startMs, zone);
  const out: Occurrence[] = [];
  const seen = new Set<string>();
  for (const day of occurrenceDays(spec, startWall.day)) {
    const ms = fromWall({ ...startWall, day }, zone);
    if (ms >= to) break;
    if (ms + Math.max(duration, 1) <= from && ms < from) continue;
    const occurrence = apply(base(ms));
    seen.add(iso(ms));
    if (occurrence && overlaps(occurrence)) out.push(occurrence);
  }
  // Modified occurrences moved into the range from an original date outside it.
  for (const ex of exceptions) {
    const original = normalize(ex.originalStartAt);
    if (ex.isCancelled || seen.has(original) || !ex.startAt) continue;
    const occurrence = apply(base(Date.parse(original)));
    if (occurrence && overlaps(occurrence)) out.push(occurrence);
  }
  return out.sort((a, b) => (a.startAt < b.startAt ? -1 : a.startAt > b.startAt ? 1 : 0));
}

/**
 * "This and following" (SPEC §5.5): the old series ends before the chosen occurrence (UNTIL = the
 * day before, or COUNT = occurrences already passed) and a new series starts at it with the
 * remaining count. Returns null when the occurrence is the first one — then the edit applies to
 * all events.
 */
export function splitSeries(
  event: Pick<EventLike, 'startAt' | 'rrule' | 'timezone' | 'allDay'>,
  occurrenceOriginalStart: string,
): { oldRrule: string; newRrule: string } | null {
  const spec = parseRRule(event.rrule);
  if (!spec) return null;
  const zone = event.allDay ? 'UTC' : event.timezone;
  const startWall = toWall(event.startAt, zone);
  const targetDay = toWall(occurrenceOriginalStart, zone).day;
  if (compareDays(targetDay, startWall.day) <= 0) return null;

  let before = 0;
  for (const day of occurrenceDays(spec, startWall.day)) {
    if (compareDays(day, targetDay) >= 0) break;
    before++;
  }
  if (before === 0) return null;

  if (spec.end.type === 'count') {
    const remaining = spec.end.count - before;
    return {
      oldRrule: toRRule({ ...spec, end: { type: 'count', count: before } }),
      newRrule: toRRule({ ...spec, end: { type: 'count', count: Math.max(1, remaining) } }),
    };
  }
  return {
    oldRrule: toRRule({ ...spec, end: { type: 'until', until: addDays(targetDay, -1) } }),
    newRrule: toRRule(spec),
  };
}

/* ------------------------------------------------------------------------------------------- */
/* Tasks                                                                                        */
/* ------------------------------------------------------------------------------------------- */

/**
 * Next occurrence of a recurring task after `current` (SPEC §5.5: only the next pending
 * occurrence exists as a row). Monthly / yearly dates clamp to the month's last day (a task "on
 * the 31st" happens on 30 April), using BYMONTHDAY as the anchor so the series returns to the 31st.
 * COUNT counts the remaining occurrences including the current one: the next row gets COUNT − 1;
 * the last one has no successor.
 */
export function nextTaskOccurrence(
  rrule: string,
  current: Day,
): { date: Day; rrule: string } | null {
  const spec = parseRRule(rrule);
  if (!spec) return null;
  if (spec.end.type === 'count' && spec.end.count <= 1) return null;

  let date: Day;
  const [y, m, d] = current.split('-').map(Number);
  switch (spec.freq) {
    case 'daily':
      date = addDays(current, spec.interval);
      break;
    case 'weekly': {
      const days = spec.byWeekday.length ? spec.byWeekday : [weekday(current)];
      const week = startOfWeek(current, 1);
      const sameWeek = days
        .map((wd) => addDays(week, (wd + 6) % 7))
        .filter((x) => compareDays(x, current) > 0)
        .sort();
      if (sameWeek.length) {
        date = sameWeek[0];
      } else {
        const nextWeek = addDays(week, 7 * spec.interval);
        date = days.map((wd) => addDays(nextWeek, (wd + 6) % 7)).sort()[0];
      }
      break;
    }
    case 'monthly': {
      const anchor = spec.byMonthDay ?? d;
      const total = m - 1 + spec.interval;
      const year = y + Math.floor(total / 12);
      const month0 = total % 12;
      date = makeDay(year, month0, Math.min(anchor, daysInMonth(year, month0)));
      break;
    }
    case 'yearly': {
      const year = y + spec.interval;
      const anchor = spec.byMonthDay ?? d;
      date = makeDay(year, m - 1, Math.min(anchor, daysInMonth(year, m - 1)));
      break;
    }
  }
  if (spec.end.type === 'until' && compareDays(date, spec.end.until) > 0) return null;
  const nextRrule =
    spec.end.type === 'count'
      ? toRRule({ ...spec, end: { type: 'count', count: spec.end.count - 1 } })
      : rrule;
  return { date, rrule: nextRrule };
}
