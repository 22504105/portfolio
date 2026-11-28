import { dayPart, frenchEyebrow } from '@/domain/greeting';

describe('dayPart', () => {
  it.each([
    [0, 'night'],
    [4, 'night'],
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [17, 'afternoon'],
    [18, 'evening'],
    [22, 'evening'],
    [23, 'night'],
  ] as const)('%i:00 is %s', (hour, part) => {
    expect(dayPart(hour)).toBe(part);
  });

  it('rejects impossible hours', () => {
    expect(() => dayPart(24)).toThrow(RangeError);
    expect(() => dayPart(-1)).toThrow(RangeError);
    expect(() => dayPart(9.5)).toThrow(RangeError);
  });
});

describe('frenchEyebrow', () => {
  it('says Bonjour by day and Bonsoir in the evening and at night', () => {
    expect(frenchEyebrow('morning')).toBe('eyebrowMorning');
    expect(frenchEyebrow('afternoon')).toBe('eyebrowMorning');
    expect(frenchEyebrow('evening')).toBe('eyebrowEvening');
    expect(frenchEyebrow('night')).toBe('eyebrowEvening');
  });
});
