/**
 * Date-only values are `YYYY-MM-DD` strings with no time zone (SPEC §5.5). All arithmetic here
 * runs in UTC so daylight-saving changes and the device time zone never shift a day.
 */
export type Day = string;

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function isDay(value: string): boolean {
  const m = DAY_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function toUtc(day: Day): number {
  if (!isDay(day)) throw new RangeError(`Not a YYYY-MM-DD day: ${day}`);
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): Day {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(day: Day, n: number): Day {
  return fromUtc(toUtc(day) + n * MS_PER_DAY);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function diffDays(a: Day, b: Day): number {
  return Math.round((toUtc(b) - toUtc(a)) / MS_PER_DAY);
}

/** JS weekday: 0 = Sunday … 6 = Saturday. */
export function weekday(day: Day): number {
  return new Date(toUtc(day)).getUTCDay();
}

/** First day of the week containing `day`, for a week starting on `weekStart` (0–6). */
export function startOfWeek(day: Day, weekStart: number): Day {
  const offset = (weekday(day) - weekStart + 7) % 7;
  return addDays(day, -offset);
}

export function compareDays(a: Day, b: Day): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Inclusive list of days from `from` to `to` (empty when from > to). */
export function daysBetween(from: Day, to: Day): Day[] {
  const out: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** A pinned IANA zone (Settings → Language & region), or null to follow the device. */
let workingZone: string | null = null;

/** Called when the pinned time zone preference changes (null = follow the device). */
export function setWorkingTimeZone(zone: string | null): void {
  workingZone = zone;
}

export function workingTimeZone(): string | null {
  return workingZone;
}

/**
 * The local calendar day of a moment, in the given IANA time zone (default: the working zone —
 * pinned, or the device's).
 */
export function localDay(at: Date, timeZone: string | undefined = workingZone ?? undefined): Day {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}
