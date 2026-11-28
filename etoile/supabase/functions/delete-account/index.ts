// Supabase Edge Function (Deno): deletes the calling user's account (SPEC §9.2).
// The user is identified from their own JWT; the service-role key exists only in the function's
// environment on Supabase (set automatically), never in the app. Deleting the auth user removes
// every row (user_id references auth.users on delete cascade); files are removed first.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const BUCKET = 'attachments';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const authorization = req.headers.get('Authorization');
  if (!authorization) return json(401, { error: 'unauthorized' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const asUser = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await asUser.auth.getUser();
  if (error || !data.user) return json(401, { error: 'unauthorized' });
  const userId = data.user.id;

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  // Files live under "<user id>/"; remove them page by page.
  for (;;) {
    const { data: files, error: listError } = await admin.storage
      .from(BUCKET)
      .list(userId, { limit: 100 });
    if (listError) return json(500, { error: 'storage_list_failed' });
    if (!files || files.length === 0) break;
    const { error: removeError } = await admin.storage
      .from(BUCKET)
      .remove(files.map((f) => `${userId}/${f.name}`));
    if (removeError) return json(500, { error: 'storage_remove_failed' });
  }
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return json(500, { error: 'delete_failed' });
  return json(200, { deleted: true });
});
