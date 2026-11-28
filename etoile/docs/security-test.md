# Security test — two accounts (SPEC §17)

Requirement: with two accounts A and B, A cannot select, insert, update, delete or download
anything belonging to B.

## 1. Automated, on real PostgreSQL (runs in CI)

`npm run test:rls` (`scripts/rls-test.ts`). Docker is not available on the build machine, so
instead of `supabase start` the test starts a throwaway PostgreSQL 18 (`embedded-postgres`), adds a
small shim for what Supabase provides (`anon` / `authenticated` roles, `auth.users`, `auth.uid()`
from the request JWT claims, the `storage.objects` table and `storage.foldername`) —
`supabase/tests/supabase-shim.sql` — and applies the **same migration file** the real project gets.
Requests run as the `authenticated` role with `request.jwt.claims` set, exactly like PostgREST.

For **every one of the 29 synced tables** it checks: the owner can insert; A cannot select B's rows
(all, by id), cannot insert a row owned by B, cannot update B's row, cannot take it over with the
upsert the sync uses, cannot delete it; `anon` cannot read; B's row is intact afterwards. For the
`attachments` bucket: A cannot list/download, upload into, move/overwrite or delete B's files and
can write to their own folder. It also checks the server-side last-write-wins trigger and that
deleting the auth user removes all of that user's rows.

Result (2026-11-29): **270 passed, 0 failed.**

Negative control: `RLS_BREAK=1 npx tsx scripts/rls-test.ts` disables RLS on `notes` and opens the
storage select policy — the test then reports 8 failures exactly there, proving the checks can fail.

What this does **not** cover: Supabase's own API gateway, the Storage HTTP service and Auth — those
are covered by the live check below.

## 2. Live, against your Supabase project

`npm run test:rls:live` (`scripts/rls-live-check.ts`) — procedure in `docs/supabase.md` §6. It uses
only the publishable key and two real test accounts, through the same client library as the app.

Result (2026-11-29, project `etoile`, eu-central-1): **237 passed, 0 failed** — 29 tables × 8
checks plus 5 storage checks, run with `RLS_KEEP=1` (nothing deleted by the script). The two test
users were created for the run and removed afterwards with the owner's confirmation (their rows
went with them by cascade; the test file was removed through the Storage API); afterwards: 0 test
users, 0 test rows, 0 test files.

## 3. Manual procedure (if you prefer to see it yourself)

1. Create two accounts A and B (two emails), confirm both.
2. On phone 1 sign in as B, create a task "B secret", a note, an expense and attach an image to the
   note; wait for "Synced".
3. On phone 2 (or after "Log out → Remove data from this phone") sign in as A, wait for "Synced":
   none of B's records or images appear.
4. In the Supabase dashboard (Table Editor shows everything as admin) note the id of B's task.
5. In the SQL editor run, as A:
   ```sql
   set local role authenticated;
   select set_config('request.jwt.claims', '{"sub":"<A user id>"}', true);
   select * from public.tasks where id = '<B task id>';          -- 0 rows
   update public.tasks set title = 'x' where id = '<B task id>'; -- UPDATE 0
   delete from public.tasks where id = '<B task id>';            -- DELETE 0
   ```
   (run the three statements in one query so the `set local` applies).
