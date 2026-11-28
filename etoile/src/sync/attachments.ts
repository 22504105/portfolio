import type { SupabaseClient } from '@supabase/supabase-js';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { Directory, File, Paths } from 'expo-file-system';

import { updateSynced, type RepoContext } from '@/db/repositories/base';
import { attachments } from '@/db/schema';

/**
 * Attachment files (SPEC §12, §17): images stay on the phone and are uploaded to the private
 * `attachments` bucket under `<user id>/<attachment id>.<ext>`; the row then records
 * `storage_path` (synced). On another device, rows with a storage path but no local file are
 * downloaded into the documents folder and `local_uri` is set locally (it is a device path).
 */
export const BUCKET = 'attachments';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
};

export function storagePathFor(userId: string, id: string, mimeType: string): string {
  return `${userId}/${id}.${EXT[mimeType] ?? 'jpg'}`;
}

function exists(uri: string | null): boolean {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export async function syncAttachmentFiles(
  client: SupabaseClient,
  ctx: RepoContext,
): Promise<{ uploaded: number; downloaded: number }> {
  let uploaded = 0;
  let downloaded = 0;

  const toUpload = ctx.db
    .select()
    .from(attachments)
    .where(
      and(
        isNull(attachments.deletedAt),
        isNull(attachments.storagePath),
        isNotNull(attachments.localUri),
      ),
    )
    .all();
  for (const a of toUpload) {
    if (!exists(a.localUri)) continue;
    const path = storagePathFor(ctx.userId, a.id, a.mimeType);
    const bytes = await new File(a.localUri!).bytes();
    const { error } = await client.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: a.mimeType, upsert: true });
    if (error) continue; // retried on the next sync
    updateSynced(ctx, attachments, a.id, { storagePath: path });
    uploaded++;
  }

  const toDownload = ctx.db
    .select()
    .from(attachments)
    .where(and(isNull(attachments.deletedAt), isNotNull(attachments.storagePath)))
    .all()
    .filter((a) => !exists(a.localUri));
  if (toDownload.length) {
    const dir = new Directory(Paths.document, 'attachments');
    dir.create({ intermediates: true, idempotent: true });
    for (const a of toDownload) {
      const file = new File(dir, a.storagePath!.split('/').pop()!);
      // Another device's path may have arrived with the row: reuse a file already downloaded.
      if (!file.exists) {
        const { data, error } = await client.storage.from(BUCKET).download(a.storagePath!);
        if (error || !data) continue;
        file.create({ overwrite: true });
        file.write(new Uint8Array(await data.arrayBuffer()));
        downloaded++;
      }
      // local_uri is a path on this device: written without an outbox entry.
      ctx.db.update(attachments).set({ localUri: file.uri }).where(eq(attachments.id, a.id)).run();
    }
  }
  return { uploaded, downloaded };
}
