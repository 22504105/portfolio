import type { SupabaseClient } from '@supabase/supabase-js';

import type { SyncTableName } from '@/db/syncTables';
import { RemoteError, type RemoteApi, type RemoteRow } from '@/sync/engine';

/** HTTP statuses worth retrying: timeouts, rate limits and server errors. */
function retryable(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

/**
 * `RemoteApi` over Supabase (PostgREST). Upserts by id and returns the stored rows (the trigger may
 * have kept a newer version); pulls by `server_updated_at`. Errors never carry row contents.
 */
export function supabaseRemote(client: SupabaseClient): RemoteApi {
  return {
    async upsert(table: SyncTableName, rows: Record<string, unknown>[]) {
      try {
        const { data, error, status } = await client
          .from(table)
          .upsert(rows, { onConflict: 'id' })
          .select('*');
        if (error)
          throw new RemoteError(
            `${table}: ${error.code ?? status} ${error.message}`,
            retryable(status),
          );
        return (data ?? []) as RemoteRow[];
      } catch (e) {
        if (e instanceof RemoteError) throw e;
        throw new RemoteError(`${table}: network error`, true);
      }
    },
    async pull(table: SyncTableName, since: string | null, limit: number) {
      try {
        let q = client
          .from(table)
          .select('*')
          .order('server_updated_at', { ascending: true })
          .limit(limit);
        if (since) q = q.gt('server_updated_at', since);
        const { data, error, status } = await q;
        if (error)
          throw new RemoteError(
            `${table}: ${error.code ?? status} ${error.message}`,
            retryable(status),
          );
        return (data ?? []) as RemoteRow[];
      } catch (e) {
        if (e instanceof RemoteError) throw e;
        throw new RemoteError(`${table}: network error`, true);
      }
    },
  };
}
