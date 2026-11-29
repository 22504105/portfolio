import { promptOnce, relockClock, useLockSession } from '@/features/lock/lockSession';

describe('lock session (survives remounts)', () => {
  beforeEach(() => {
    useLockSession.setState({
      owner: null,
      unlocked: { app: false, journal: false, finance: false },
      autoPrompted: false,
    });
  });

  it('a second unlock while the prompt is open gets the same result, from one system prompt', async () => {
    let resolve: (ok: boolean) => void = () => {};
    const prompt = jest.fn(() => new Promise<boolean>((r) => (resolve = r)));
    const first = promptOnce(prompt); // lock screen, first copy
    const second = promptOnce(prompt); // the same screen after the language remount
    expect(prompt).toHaveBeenCalledTimes(1);
    resolve(true);
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    // a new prompt can open afterwards
    promptOnce(() => Promise.resolve(false));
  });

  it('the unlocked state and the automatic prompt flag live outside components', () => {
    const s = useLockSession.getState();
    s.setOwner('user-a');
    s.setAutoPrompted(true);
    s.markUnlocked('app');
    expect(useLockSession.getState().unlocked.app).toBe(true);
    s.setOwner('user-a'); // same account: kept
    expect(useLockSession.getState().unlocked.app).toBe(true);
    useLockSession.getState().relockAll();
    expect(useLockSession.getState()).toMatchObject({
      unlocked: { app: false },
      autoPrompted: false,
    });
  });

  it('another account starts locked', () => {
    const s = useLockSession.getState();
    s.setOwner('user-a');
    s.markUnlocked('journal');
    s.setOwner('user-b');
    expect(useLockSession.getState().unlocked.journal).toBe(false);
  });

  it("the prompt's own pause does not re-lock, even with re-lock immediately", async () => {
    let resolve: (ok: boolean) => void = () => {};
    const done = promptOnce(
      () => new Promise<boolean>((r) => (resolve = r)),
      () => 5_000,
    );
    relockClock.onBackground(4_000);
    resolve(true);
    await done;
    expect(relockClock.onActive(5_100, 0)).toBe(false);
  });
});
