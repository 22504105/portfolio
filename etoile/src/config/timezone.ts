import { getCalendars } from 'expo-localization';

/**
 * The device's IANA time zone (SPEC §5.5). New events store it; the calendar displays in it. A
 * pinned zone from Settings arrives with that setting (Phase 7).
 */
export function deviceTimeZone(): string {
  try {
    return getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  } catch {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  }
}
