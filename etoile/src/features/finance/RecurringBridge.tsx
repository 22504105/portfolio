import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useRepositories } from '@/db/DatabaseProvider';
import { localDay } from '@/domain/dates';

/**
 * Generates due recurring transactions when the app opens and whenever it returns to the
 * foreground (SPEC §14.1). Idempotent: already generated or deleted occurrences are never redone.
 */
export function RecurringBridge() {
  const repos = useRepositories();
  useEffect(() => {
    const run = () => {
      try {
        repos.recurring.generateDue(localDay(new Date()));
      } catch (e) {
        console.error('[recurring] generation failed', e instanceof Error ? e.message : 'unknown');
      }
    };
    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, [repos]);
  return null;
}
