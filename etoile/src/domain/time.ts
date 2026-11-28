import { isDay, type Day } from './dates';

/**
 * Wall-clock helpers for timed tasks (SPEC §5.5). Points in time are stored as UTC ISO strings;
 * the user enters a local day + HH:MM in the device time zone. (A pinned time zone from Settings
 * arrives in Phase 7 together with the setting itself.)
 */

export type Hhmm = string;

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isHhmm(value: string): boolean {
  return HHMM_RE.test(value);
}

/** Local `day` + `HH:MM` in the device time zone → UTC ISO string. */
export function localToIso(day: Day, time: Hhmm): string {
  if (!isDay(day)) throw new RangeError(`Not a YYYY-MM-DD day: ${day}`);
  const m = HHMM_RE.exec(time);
  if (!m) throw new RangeError(`Not an HH:MM time: ${time}`);
  const [y, mo, d] = day.split('-').map(Number);
  return new Date(y, mo - 1, d, Number(m[1]), Number(m[2])).toISOString();
}

/** UTC ISO → `HH:MM` on the device clock. */
export function isoToHhmm(iso: string): Hhmm {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function addMinutesIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

/** `HH:MM` → minutes since midnight. */
export function hhmmToMinutes(time: Hhmm): number {
  const m = HHMM_RE.exec(time);
  if (!m) throw new RangeError(`Not an HH:MM time: ${time}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Minutes since midnight (0–1439) → `HH:MM`. */
export function minutesToHhmm(minutes: number): Hhmm {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes >= 24 * 60) {
    throw new RangeError(`minutes must be 0..1439, got ${minutes}`);
  }
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * Formats a clock time for display. `24h` → "14:30"; `12h` → "2:30 PM" (localized day-period
 * marker). `time` is `HH:MM`.
 */
export function formatClock(time: Hhmm, timeFormat: '24h' | '12h', locale: string): string {
  const minutes = hhmmToMinutes(time);
  // A plain wall time: formatted in UTC so no zone rule can shift it. (A local Date in the year 2000
  // was off by an hour in Minsk: Intl applies the historical UTC+2, Hermes' Date the current +3.)
  const date = new Date(Date.UTC(2000, 0, 1, Math.floor(minutes / 60), minutes % 60));
  return new Intl.DateTimeFormat(locale, {
    hour: timeFormat === '24h' ? '2-digit' : 'numeric',
    minute: '2-digit',
    hour12: timeFormat === '12h',
    timeZone: 'UTC',
  }).format(date);
}
