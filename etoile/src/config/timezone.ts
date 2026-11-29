import { getCalendars } from 'expo-localization';

import { setWorkingTimeZone } from '@/domain/time';

/**
 * Time zone (SPEC §5.5, §18): the device's IANA zone, unless the user pinned one in Language &
 * region. New events store it; the calendar displays in it.
 */
let pinned: string | null = null;

/** The device's own zone, ignoring any pinned zone (shown in Settings). */
export function systemTimeZone(): string {
  try {
    return getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  } catch {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  }
}

/** The zone the app works in: the pinned one, or the device's. */
export function deviceTimeZone(): string {
  return pinned ?? systemTimeZone();
}

/** Set from preferences (PreferencesBridge); null follows the device. */
export function setPinnedTimeZone(zone: string | null): void {
  pinned = zone && isValidTimeZone(zone) ? zone : null;
  // Clock times (task times, event times on screen) follow the same zone as calendar days.
  setWorkingTimeZone(pinned);
}

export function isValidTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** A short list of common zones for the picker (Hermes has no Intl.supportedValuesOf). */
export const COMMON_TIME_ZONES = [
  'Europe/Minsk',
  'Europe/Moscow',
  'Europe/Kyiv',
  'Europe/Warsaw',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/London',
  'Europe/Istanbul',
  'Asia/Tbilisi',
  'Asia/Almaty',
  'Asia/Dubai',
  'Asia/Tokyo',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
] as const;
