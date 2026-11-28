import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';

import { useDatabase } from './DatabaseProvider';
import type { Repositories } from './repositories';

/**
 * Live read through repositories: re-runs `read` whenever one of `tables` changes (expo-sqlite
 * change events, the same mechanism `useLiveQuery` uses). For reads that combine several tables or
 * need computation — e.g. events + exceptions expanded for a range — where a single live select
 * does not fit. Reads stay synchronous and in one place; writes still go through repositories.
 */
export function useRepoQuery<T>(
  tables: readonly string[],
  read: (repos: Repositories) => T,
  deps: readonly unknown[],
): T {
  const { repos } = useDatabase();
  const [version, setVersion] = useState(0);
  const key = tables.join(',');

  useEffect(() => {
    const watched = new Set(key.split(','));
    const sub = addDatabaseChangeListener(({ tableName }) => {
      if (watched.has(tableName)) setVersion((v) => v + 1);
    });
    return () => sub.remove();
  }, [key]);

  // Deps are plain values (days, ids); a string key keeps the dependency list a literal.
  const depsKey = JSON.stringify(deps);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => read(repos), [repos, version, depsKey]);
}
