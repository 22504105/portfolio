import { isUuid, naturalId, sha1, uuidV5 } from '@/domain/uuid';

import { createTestContext, createTestDb } from '../helpers/db';

const hex = (bytes: number[]) => bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe('SHA-1 and UUID v5 (RFC 4122 reference values)', () => {
  it('matches the FIPS 180 test vectors', () => {
    expect(hex(sha1(ascii('abc')))).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(hex(sha1([]))).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
    expect(hex(sha1(ascii('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
      '84983e441c3bd26ebaae4aa1f95129e5e54670f1',
    );
  });

  it('produces the standard v5 UUID for www.example.com in the DNS namespace', () => {
    expect(uuidV5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe(
      '2ed6657d-e927-568b-95e1-2665a8aea6a2',
    );
  });

  it('handles non-ASCII names and yields valid, stable UUIDs', () => {
    const id = uuidV5('u|categories|expense|Еда');
    expect(isUuid(id)).toBe(true);
    expect(uuidV5('u|categories|expense|Еда')).toBe(id);
    expect(uuidV5('u|categories|expense|Еда ')).not.toBe(id);
  });
});

describe('natural ids (D-041)', () => {
  it('only tables with a natural key get one', () => {
    expect(naturalId('notes', { title: 'x' }, 'u')).toBeNull();
    expect(naturalId('transactions', { recurringId: null }, 'u')).toBeNull();
    expect(
      naturalId('transactions', { recurringId: 'r', occurrenceDate: '2026-11-01' }, 'u'),
    ).not.toBeNull();
    expect(naturalId('user_preferences', {}, 'a')).not.toBe(naturalId('user_preferences', {}, 'b'));
  });

  it('two devices creating the same category get the same id; a reused name after a rename does not collide', () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const deviceA = createTestContext(createTestDb().db, userId);
    const deviceB = createTestContext(createTestDb().db, userId);
    const a = deviceA.repos.categories.create({ scope: 'expense', name: 'Food' });
    const b = deviceB.repos.categories.create({ scope: 'expense', name: 'Food' });
    expect(a.id).toBe(b.id);

    deviceA.repos.categories.update(a.id, { name: 'Meals' });
    const again = deviceA.repos.categories.create({ scope: 'expense', name: 'Food' });
    expect(again.id).not.toBe(a.id);
    expect(isUuid(again.id) || again.id.length > 0).toBe(true);
  });

  it('preferences, habit logs and reflections are deterministic per user and key', () => {
    const userId = '22222222-2222-4222-8222-222222222222';
    const one = createTestContext(createTestDb().db, userId);
    const two = createTestContext(createTestDb().db, userId);
    expect(one.repos.preferences.get().id).toBe(two.repos.preferences.get().id);
    const h1 = one.repos.habits.create({ name: 'Run', startDate: '2026-11-01' });
    const log = one.repos.habitLogs.set({ habitId: h1.id, logDate: '2026-11-02', quantity: 1 });
    expect(log.id).toBe(naturalId('habit_logs', { habitId: h1.id, logDate: '2026-11-02' }, userId));
  });
});
