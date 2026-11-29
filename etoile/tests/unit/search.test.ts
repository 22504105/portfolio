import { buildFtsQuery, excerpt, highlight, matchesAll, queryTerms } from '@/domain/search';

describe('search helpers', () => {
  it('splits the query into lower-cased words without punctuation', () => {
    expect(queryTerms('  Эссе, "Bauhaus"-poster! ')).toEqual(['эссе', 'bauhaus', 'poster']);
    expect(queryTerms('***')).toEqual([]);
  });

  it('builds a quoted prefix FTS expression', () => {
    expect(buildFtsQuery('ess Notes')).toBe('"ess"* AND "notes"*');
    expect(buildFtsQuery('  ')).toBeNull();
  });

  it('requires every term in some field', () => {
    expect(matchesAll(['edit', 'mag'], 'Editorial', 'Magazine')).toBe(true);
    expect(matchesAll(['edit', 'zzz'], 'Editorial', null)).toBe(false);
    expect(matchesAll([], 'x')).toBe(false);
  });

  it('marks every occurrence for highlighting, merging overlaps', () => {
    expect(highlight('Editorial edit', ['edit', 'tori'])).toEqual([
      { text: 'Editori', match: true },
      { text: 'al ', match: false },
      { text: 'edit', match: true },
    ]);
    expect(highlight('plain', ['zz'])).toEqual([{ text: 'plain', match: false }]);
  });

  it('cuts an excerpt around the first match', () => {
    const text = `${'a '.repeat(60)}editorial headers ${'b '.repeat(60)}`;
    const e = excerpt(text, ['editorial'], 10);
    expect(e.startsWith('…')).toBe(true);
    expect(e.endsWith('…')).toBe(true);
    expect(e).toContain('editorial');
  });
});
