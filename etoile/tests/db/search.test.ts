import { createTestContext, createTestDb } from '../helpers/db';

function setup(userId = 'guest') {
  const { db, sqlite } = createTestDb();
  return { sqlite, db, ...createTestContext(db, userId) };
}

const ALL = [
  'tasks',
  'events',
  'notes',
  'journal',
  'ideas',
  'projects',
  'goals',
  'habits',
  'transactions',
] as const;

describe('global search (SPEC §15)', () => {
  it('finds notes and journal entries by body text through FTS5, case-insensitively in Cyrillic', () => {
    const { repos } = setup();
    repos.notes.create({ title: 'Типографика', bodyMd: 'Пары шрифтов для Эссе и заголовков' });
    repos.notes.create({ title: 'Groceries', bodyMd: 'milk, bread' });
    repos.journal.create({ entryDate: '2026-11-20', bodyMd: 'Писала эссе весь вечер' });
    const hits = repos.search.search('эссе', ALL);
    expect(hits.map((h) => h.type).sort()).toEqual(['journal', 'notes']);
    expect(hits.find((h) => h.type === 'notes')?.detail).toContain('Эссе');
  });

  it('matches word prefixes and requires every word', () => {
    const { repos } = setup();
    repos.notes.create({ title: 'Typography', bodyMd: 'pairings for editorial headers' });
    expect(repos.search.search('edit head', ALL)).toHaveLength(1);
    expect(repos.search.search('edit missing', ALL)).toHaveLength(0);
  });

  it('keeps the FTS index in step with edits, deletes and restores', () => {
    const { repos } = setup();
    const n = repos.notes.create({ title: 'Draft', bodyMd: 'bauhaus poster' });
    expect(repos.search.search('bauhaus', ALL)).toHaveLength(1);
    repos.notes.update(n.id, { bodyMd: 'swiss poster' });
    expect(repos.search.search('bauhaus', ALL)).toHaveLength(0);
    expect(repos.search.search('swiss', ALL)).toHaveLength(1);
    repos.notes.remove(n.id);
    expect(repos.search.search('swiss', ALL)).toHaveLength(0);
    repos.notes.restore(n.id);
    expect(repos.search.search('swiss', ALL)).toHaveLength(1);
  });

  it('searches short fields of tasks, events, ideas, projects, goals, habits and transactions', () => {
    const { repos } = setup();
    repos.tasks.create({ title: 'Editorial layout', date: '2026-12-04' });
    repos.events.create({
      title: 'Editorial review',
      startAt: '2026-12-01T11:00:00.000Z',
      endAt: '2026-12-01T12:00:00.000Z',
      timezone: 'UTC',
    });
    repos.ideas.create({ title: 'Zine', body: 'an editorial zine' });
    repos.projects.create({ name: 'Editorial Magazine' });
    repos.goals.create({ name: 'Editorial portfolio' });
    repos.habits.create({ name: 'Editorial reading', startDate: '2026-11-01' });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 900,
      currency: 'EUR',
      occurredOn: '2026-11-24',
      description: 'Editorial magazine issue',
    });
    const types = repos.search.search('EDITORIAL', ALL).map((h) => h.type);
    expect(types.sort()).toEqual(
      ['events', 'goals', 'habits', 'ideas', 'projects', 'tasks', 'transactions'].sort(),
    );
  });

  it('returns only allowed types, so locked journal and finance stay hidden', () => {
    const { repos } = setup();
    repos.journal.create({ entryDate: '2026-11-20', bodyMd: 'secret plans' });
    repos.transactions.create({
      kind: 'expense',
      amountMinor: 100,
      currency: 'EUR',
      occurredOn: '2026-11-24',
      description: 'secret gift',
    });
    repos.notes.create({ title: 'secret recipe', bodyMd: '' });
    const allowed = ALL.filter((x) => x !== 'journal' && x !== 'transactions');
    expect(repos.search.search('secret', allowed).map((h) => h.type)).toEqual(['notes']);
  });

  it('treats FTS syntax in the query as plain text', () => {
    const { repos } = setup();
    repos.notes.create({ title: 'A', bodyMd: 'near the end' });
    expect(() => repos.search.search('NEAR( "end" OR body:*', ALL)).not.toThrow();
    expect(repos.search.search('"near', ALL)).toHaveLength(1);
    expect(repos.search.search('  ***  ', ALL)).toEqual([]);
  });

  it("never returns another account's rows", () => {
    const { db } = createTestDb();
    const a = createTestContext(db, 'user-a');
    const b = createTestContext(db, 'user-b');
    a.repos.notes.create({ title: 'Alpha', bodyMd: 'shared word' });
    b.repos.tasks.create({ title: 'shared word task' });
    expect(a.repos.search.search('shared', ALL).map((h) => h.type)).toEqual(['notes']);
    expect(b.repos.search.search('shared', ALL).map((h) => h.type)).toEqual(['tasks']);
  });
});
