import { randomUUID } from 'expo-crypto';

import { localDay } from '@/domain/dates';
import { i18n } from '@/i18n';

import { openAppDatabase } from '../client';
import { createRepositories } from '../repositories';
import { DEMO_USER_ID } from '../types';
import { seedDemoData } from './seed';

/**
 * Prepares `etoile-demo.db` (development builds only, SPEC §19.4): opens the demo file on its own,
 * seeds it once, closes it. The caller then switches the app to the demo owner.
 */
export function prepareDemoDatabase(
  language: 'en' | 'ru' = i18n.language === 'ru' ? 'ru' : 'en',
): void {
  const t = i18n.getFixedT(language);
  const opened = openAppDatabase({ kind: 'demo' });
  try {
    const repos = createRepositories({
      db: opened.db,
      userId: DEMO_USER_ID,
      now: () => new Date().toISOString(),
      newId: randomUUID,
    });
    seedDemoData(
      repos,
      localDay(new Date()),
      {
        interest: (key) => t(`onboarding.interests.${key}`),
        habit: (key) => t(`categories.habit.${key}`),
      },
      new Date().toISOString(),
      language,
    );
  } finally {
    opened.close();
  }
}
