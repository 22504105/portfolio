import { tabLabelSize } from '@/components/layout/tabLabelSize';

describe('tabLabelSize (SPEC §8)', () => {
  it('uses 12 at normal scale on a large phone', () => {
    expect(tabLabelSize(412 / 5 - 8, 1, 8)).toBe(12);
  });

  it('grows with the font scale while it still fits', () => {
    expect(tabLabelSize(200, 1.3, 5)).toBeCloseTo(15.6);
  });

  it('shrinks to fit a 360 dp phone at 1.3x, but never below 10', () => {
    const size = tabLabelSize(360 / 5 - 8, 1.3, 8);
    expect(size).toBeGreaterThanOrEqual(10);
    expect(size).toBeLessThan(12 * 1.3);
  });

  it('stops at 10 for very long labels (truncation takes over)', () => {
    expect(tabLabelSize(64, 1, 14)).toBe(10);
  });
});
