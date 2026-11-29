import { create } from 'zustand';

import { createRelockClock } from '@/domain/lock';

/**
 * Lock state that must survive remounts. The app tree is remounted on a language change — at
 * start-up too, when the stored language replaces the default — so state kept in a component was
 * lost mid-unlock: the fingerprint prompt opened by the first copy succeeded, but its result went
 * to the unmounted copy, while the new copy's own prompt was refused (one prompt at a time) and the
 * user had to tap Unlock and authenticate again. Here it lives outside React, per account.
 */
export type LockSection = 'app' | 'journal' | 'finance';

const LOCKED: Record<LockSection, boolean> = { app: false, journal: false, finance: false };

type LockSessionState = {
  /** Which account / guest file this state belongs to (reset when it changes). */
  owner: string | null;
  unlocked: Record<LockSection, boolean>;
  /** The app lock already showed its automatic prompt in this locked period. */
  autoPrompted: boolean;
  setOwner: (owner: string) => void;
  markUnlocked: (section: LockSection) => void;
  relockAll: () => void;
  setAutoPrompted: (value: boolean) => void;
};

export const useLockSession = create<LockSessionState>((set, get) => ({
  owner: null,
  unlocked: LOCKED,
  autoPrompted: false,
  setOwner: (owner) => {
    if (get().owner !== owner) set({ owner, unlocked: LOCKED, autoPrompted: false });
  },
  markUnlocked: (section) => set((s) => ({ unlocked: { ...s.unlocked, [section]: true } })),
  relockAll: () => set({ unlocked: LOCKED, autoPrompted: false }),
  setAutoPrompted: (value) => set({ autoPrompted: value }),
}));

/** Background time for re-locking (its own prompt's pause / resume never counts). */
export const relockClock = createRelockClock();

let pendingPrompt: Promise<boolean> | null = null;

/**
 * Runs `prompt` unless a system prompt is already open, in which case the caller gets the open
 * prompt's result — so every copy of the lock screen sees the same success.
 */
export function promptOnce(prompt: () => Promise<boolean>, now = () => Date.now()) {
  if (pendingPrompt) return pendingPrompt;
  relockClock.beginAuth();
  pendingPrompt = prompt().finally(() => {
    relockClock.endAuth(now());
    pendingPrompt = null;
  });
  return pendingPrompt;
}
