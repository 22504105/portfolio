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

/** After our own prompt closes, a late "background" event within this time is still the prompt. */
const PROMPT_GRACE_MS = 1500;

/**
 * Tracks background time for re-locking. On Android the system fingerprint / PIN prompt pauses the
 * app, which arrives as background → active; that round trip must not count, or "re-lock
 * immediately" would lock again right after a successful unlock and ask a second time.
 */
export function createRelockClock() {
  let backgroundAt: number | null = null;
  let authenticating = false;
  let authEndedAt = -Infinity;
  return {
    beginAuth() {
      authenticating = true;
    },
    endAuth(now: number) {
      authenticating = false;
      authEndedAt = now;
      backgroundAt = null;
    },
    onBackground(now: number) {
      if (authenticating || now - authEndedAt < PROMPT_GRACE_MS) return;
      backgroundAt = now;
    },
    /** True when the app has to lock again. */
    onActive(now: number, timeoutSec: number): boolean {
      const relock = !authenticating && shouldRelock(backgroundAt, now, timeoutSec);
      backgroundAt = null;
      return relock;
    },
  };
}
