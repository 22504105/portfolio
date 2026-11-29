import { createRelockClock, shouldRelock } from '@/domain/lock';

describe('re-lock timeout (SPEC §17)', () => {
  it('locks again only after the chosen time in the background', () => {
    expect(shouldRelock(null, 10_000, 60)).toBe(false);
    expect(shouldRelock(0, 59_999, 60)).toBe(false);
    expect(shouldRelock(0, 60_000, 60)).toBe(true);
    expect(shouldRelock(5_000, 5_000, 0)).toBe(true); // "immediately"
    expect(shouldRelock(0, 1_000, -5)).toBe(true); // a negative value counts as immediately
  });
});

describe('re-lock clock and the fingerprint prompt', () => {
  it('ignores the background / active round trip caused by our own prompt', () => {
    const clock = createRelockClock();
    clock.beginAuth();
    clock.onBackground(1_000); // the system prompt pauses the app
    clock.endAuth(2_000); // fingerprint accepted
    expect(clock.onActive(2_100, 0)).toBe(false); // "immediately" must not ask again
  });

  it('ignores a late background event right after the prompt closed', () => {
    const clock = createRelockClock();
    clock.beginAuth();
    clock.endAuth(2_000);
    clock.onBackground(2_300);
    expect(clock.onActive(2_400, 0)).toBe(false);
  });

  it('still re-locks after a real trip to the background', () => {
    const clock = createRelockClock();
    clock.beginAuth();
    clock.endAuth(2_000);
    clock.onBackground(10_000);
    expect(clock.onActive(10_500, 0)).toBe(true);
    clock.onBackground(20_000);
    expect(clock.onActive(30_000, 60)).toBe(false);
    clock.onBackground(40_000);
    expect(clock.onActive(100_000, 60)).toBe(true);
  });
});
