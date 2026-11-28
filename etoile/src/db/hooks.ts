import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useMemo } from 'react';

import { useDatabase } from './DatabaseProvider';
import { decodePreferences, type Preferences } from './repositories/preferences';
import { userPreferences } from './schema';

/**
 * Live preferences of the current user. The row is created with defaults on first use, then the
 * live query re-renders whenever any screen updates preferences.
 */
export function usePreferences(): Preferences | undefined {
  const { db, repos, userId } = useDatabase();

  useEffect(() => {
    repos.preferences.get(); // ensures the row exists
  }, [repos]);

  const { data } = useLiveQuery(
    db.select().from(userPreferences).where(eq(userPreferences.userId, userId)),
    [userId],
  );
  const row = (data as (typeof userPreferences.$inferSelect)[] | undefined)?.[0];
  return useMemo(() => (row ? decodePreferences(row) : undefined), [row]);
}
