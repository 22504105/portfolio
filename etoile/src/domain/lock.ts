/**
 * App / journal / finance lock (SPEC §17). Re-lock after the app has been in the background for at
 * least `timeoutSec` seconds (0 = immediately). The lock protects access on this device; it is not
 * encryption of stored data.
 */
export function shouldRelock(
  backgroundAt: number | null,
  now: number,
  timeoutSec: number,
): boolean {
  if (backgroundAt === null) return false;
  return now - backgroundAt >= Math.max(0, timeoutSec) * 1000;
}

/** Re-lock choices offered in Privacy & security, seconds. */
export const LOCK_TIMEOUTS = [0, 60, 300, 900, 3600] as const;
