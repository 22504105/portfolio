import { contrastPairs, contrastRatio, darkColors, lightColors } from '@/theme';
import { QUICK_CREATE_ITEMS } from '@/features/quick-create/items';

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('agrees with the figures in SPEC §6.2', () => {
    expect(contrastRatio(lightColors.text, lightColors.bg)).toBeCloseTo(10.9, 0);
    expect(contrastRatio(lightColors.primary, lightColors.bg)).toBeCloseTo(5.1, 0);
    expect(contrastRatio(darkColors.text, darkColors.bg)).toBeCloseTo(13.6, 0);
  });
});

describe.each([
  ['light', lightColors],
  ['dark', darkColors],
])('%s theme contrast (SPEC §6.2)', (name, colors) => {
  it.each(contrastPairs.map((p) => [`${p.fg} on ${p.bg} (${p.note})`, p] as const))(
    '%s',
    (_label, pair) => {
      const ratio = contrastRatio(colors[pair.fg], colors[pair.bg]);
      const min = name === 'dark' ? (pair.minDark ?? pair.min) : pair.min;
      expect(ratio).toBeGreaterThanOrEqual(min);
    },
  );

  it.each(QUICK_CREATE_ITEMS.map((i) => [i.kind, i] as const))(
    'quick-create %s icon is at least 3:1 on its badge',
    (_kind, item) => {
      const background = colors[item.fill ?? 'bg'];
      expect(contrastRatio(colors[item.iconColor], background)).toBeGreaterThanOrEqual(3);
    },
  );
});
