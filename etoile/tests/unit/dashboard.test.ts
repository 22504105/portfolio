import { moveSection, resolveLayout } from '@/domain/dashboard';

describe('Today sections layout', () => {
  it('uses the saved order and visibility, appends new sections, drops unknown and duplicates', () => {
    expect(
      resolveLayout([
        { section: 'habits', hidden: false },
        { section: 'tasks', hidden: true },
        { section: 'old', hidden: false },
        { section: 'habits', hidden: true },
      ]).map((l) => `${l.section}${l.hidden ? '-' : ''}`),
    ).toEqual(['habits', 'tasks-', 'schedule', 'upcoming', 'quickNote', 'glance']);
    expect(resolveLayout([]).map((l) => l.section)[0]).toBe('schedule');
  });

  it('moves a section up or down and stops at the ends', () => {
    const l = resolveLayout([]);
    expect(
      moveSection(l, 'tasks', -1)
        .map((x) => x.section)
        .slice(0, 2),
    ).toEqual(['tasks', 'schedule']);
    expect(moveSection(l, 'schedule', -1)).toEqual(l);
    expect(moveSection(l, 'glance', 1)).toEqual(l);
  });
});
