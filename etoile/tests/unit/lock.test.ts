import { shouldRelock } from '@/domain/lock';

describe('re-lock timeout (SPEC §17)', () => {
  it('locks again only after the chosen time in the background', () => {
    expect(shouldRelock(null, 10_000, 60)).toBe(false);
    expect(shouldRelock(0, 59_999, 60)).toBe(false);
    expect(shouldRelock(0, 60_000, 60)).toBe(true);
    expect(shouldRelock(5_000, 5_000, 0)).toBe(true); // "immediately"
    expect(shouldRelock(0, 1_000, -5)).toBe(true); // a negative value counts as immediately
  });
});
