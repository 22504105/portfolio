import { syncOutbox } from '@/db/schema';
import { naturalId } from '@/domain/uuid';
import { pendingCount } from '@/sync/engine';
import { adoptGuestName, guestImportPending, hasGuestData, importGuestData } from '@/sync/guest';

import { createTestContext, createTestDb } from '../helpers/db';

const USER = '44444444-4444-4444-8444-444444444444';
const now = () => '2026-11-29T09:00:00.000Z';

function guestWithData() {
  const { db } = createTestDb();
  const { repos } = createTestContext(db, 'guest');
  repos.preferences.update({ weekStart: 0 });
  const food = repos.categories.create({ scope: 'expense', name: 'Food' });
  const t = repos.transactions.create({
    kind: 'expense',
    amountMinor: 850,
    currency: 'EUR',
    occurredOn: '2026-11-28',
    categoryId: food.id,
  });
  const note = repos.notes.create({ title: 'Lecture', bodyMd: 'x' });
  repos.notes.setTags(note.id, ['uni']);
  const gone = repos.tasks.create({ title: 'Deleted' });
  repos.tasks.remove(gone.id);
  return { db, repos, food, t, note };
}

describe('guest → account (SPEC §5.3)', () => {
  it('detects whether the guest really has data', () => {
    const { db } = createTestDb();
    const { repos } = createTestContext(db, 'guest');
    repos.preferences.get();
    expect(hasGuestData(db)).toBe(false);
    repos.tasks.create({ title: 'x' });
    expect(hasGuestData(db)).toBe(true);
  });

  it('copy: every live row moves to the new account with its user id, ready to push', () => {
    const guest = guestWithData();
    const { db: target } = createTestDb();
    const r = importGuestData(guest.db, target, USER, 'copy', now);
    expect(r.conflicts).toBe(0);
    const account = createTestContext(target, USER).repos;
    const tx = account.transactions.list();
    expect(tx).toHaveLength(1);
    expect(tx[0].userId).toBe(USER);
    // The category got the account's deterministic id and the transaction follows it.
    const foodId = naturalId('categories', { scope: 'expense', name: 'Food' }, USER);
    expect(tx[0].categoryId).toBe(foodId);
    expect(account.categories.list('expense').map((c) => c.id)).toEqual([foodId]);
    expect(account.preferences.get().weekStart).toBe(0);
    expect(account.notes.list().map((n) => n.title)).toEqual(['Lecture']);
    // Deleted guest rows are not carried over; everything else is queued for the first push.
    expect(account.tasks.listInbox()).toEqual([]);
    expect(account.notes.tagsOf(account.notes.list()[0].id)).toEqual(['uni']);
    expect(pendingCount(target)).toBe(r.imported);
    expect(guestImportPending(target)).toBe(true);
    expect(
      target
        .select()
        .from(syncOutbox)
        .all()
        .every((e) => e.op === 'upsert'),
    ).toBe(true);
  });

  it('merge: same-named categories become one, the account keeps its preferences', () => {
    const guest = guestWithData();
    const { db: target } = createTestDb();
    const account = createTestContext(target, USER).repos;
    account.preferences.update({ weekStart: 1 });
    const accountFood = account.categories.create({ scope: 'expense', name: 'Food' });
    account.categories.create({ scope: 'expense', name: 'Travel' });

    importGuestData(guest.db, target, USER, 'merge', now);
    const names = account.categories.list('expense').map((c) => c.name);
    expect(names.sort()).toEqual(['Food', 'Travel']);
    expect(account.transactions.list()[0].categoryId).toBe(accountFood.id);
    expect(account.preferences.get().weekStart).toBe(1);
    expect(account.notes.list()).toHaveLength(1);
  });
});

describe('the name typed during onboarding', () => {
  function guestNamed(name: string) {
    const { db } = createTestDb();
    const { repos } = createTestContext(db, 'guest');
    repos.profiles.update({ displayName: name });
    return db;
  }

  it('fills an empty account name, even when the guest has no other data', () => {
    const guest = guestNamed('Евгений');
    expect(hasGuestData(guest)).toBe(false);
    const { db } = createTestDb();
    const { repos } = createTestContext(db, USER);
    repos.profiles.getOrCreate(); // a screen read it before the pull
    expect(adoptGuestName(guest, repos)).toBe(true);
    expect(repos.profiles.getOrCreate().displayName).toBe('Евгений');
    // and it is queued for the server
    expect(pendingCount(db)).toBeGreaterThan(0);
  });

  it('never replaces a name the account already has', () => {
    const guest = guestNamed('Гость');
    const { db } = createTestDb();
    const { repos } = createTestContext(db, USER);
    repos.profiles.update({ displayName: 'Евгений' });
    expect(adoptGuestName(guest, repos)).toBe(false);
    expect(repos.profiles.getOrCreate().displayName).toBe('Евгений');
  });

  it('does nothing when the guest left the name empty', () => {
    const guest = guestNamed('   ');
    const { db } = createTestDb();
    const { repos } = createTestContext(db, USER);
    expect(adoptGuestName(guest, repos)).toBe(false);
    expect(repos.profiles.getOrCreate().displayName).toBe('');
  });
});
