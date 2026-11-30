import * as SecureStore from 'expo-secure-store';
import { deleteDatabaseSync } from 'expo-sqlite';

import { setLanguage } from '@/i18n';

import { dbFileName } from '../types';
import { prepareDemoDatabase } from './index';

/**
 * Development builds only: remembers that the demo database is open, so it stays open after a
 * restart. `EXPO_PUBLIC_START_IN_DEMO=ru|en` at build time opens it on the very first start, already
 * filled in that language. The user's own files are never touched; "Back to your data" leaves.
 */
const KEY = 'etoile.demoMode';
const SEED_KEY = 'etoile.demoSeed';
/** Raise when the seed changes: the demo file (only that one) is created again. */
const SEED_VERSION = '2';

export function rememberDemoMode(on: boolean): void {
  try {
    SecureStore.setItem(KEY, on ? '1' : '0');
  } catch {
    // Not remembered: the next start opens the user's own data.
  }
}

/** Whether to open the demo file at start; seeds it first. */
export function startInDemo(): boolean {
  const language = process.env.EXPO_PUBLIC_START_IN_DEMO;
  try {
    const saved = SecureStore.getItem(KEY);
    const on = saved === null ? language === 'ru' || language === 'en' : saved === '1';
    if (!on) return false;
    if (SecureStore.getItem(SEED_KEY) !== SEED_VERSION) {
      try {
        deleteDatabaseSync(dbFileName({ kind: 'demo' }));
      } catch {
        // No demo file yet.
      }
      SecureStore.setItem(SEED_KEY, SEED_VERSION);
    }
    // Names the seed takes from i18n (finance categories) follow the demo's language.
    const lang = language === 'ru' || language === 'en' ? language : undefined;
    if (lang) setLanguage(lang);
    prepareDemoDatabase(lang);
    return true;
  } catch (error) {
    console.error('[demo] could not open', error instanceof Error ? error.message : 'unknown');
    return false;
  }
}
