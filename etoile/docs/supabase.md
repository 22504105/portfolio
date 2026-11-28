# Supabase — setup for accounts and sync (Phase 6)

ÉTOILE works fully without Supabase (guest, local only). These steps turn on accounts and cloud
sync. The app never contains the service-role key: only the project URL and the publishable (anon)
key are bundled — both are designed to be public, and row-level security protects the data.

## 1. Create the project

1. <https://supabase.com/dashboard> → **New project** (free plan). Region: closest to you
   (e.g. `eu-central-1`). Save the database password somewhere private (it is not needed by the app).
2. Wait until the project is ready.

## 2. Apply the schema

The schema is generated from the app's local schema:
`supabase/migrations/20261129000000_etoile_init.sql` (tables, `server_updated_at` triggers, RLS on
every table, the private `attachments` bucket with per-user policies, tombstone purge function).

Either way works:

- **SQL editor (no tools):** Dashboard → SQL Editor → New query → paste the whole file → Run.
- **Supabase CLI:** `npx supabase login`, `npx supabase link --project-ref <ref>`,
  `npx supabase db push` (from `etoile/`).

After editing the local schema, regenerate with `npm run supabase:schema` and add a new migration
file (never edit an applied one).

## 3. Auth settings (Dashboard → Authentication)

- **Sign In / Providers → Email:** enabled; **Confirm email:** on.
- **URL Configuration:**
  - Site URL: `etoile://auth-callback`
  - Redirect URLs: add `etoile://auth-callback` and `etoile://reset-password`
- Email templates can stay default (they contain the confirmation / reset link). The built-in
  email service of the free plan is rate-limited (a few emails per hour) and meant for testing; for
  real users configure your own SMTP (Authentication → Emails → SMTP), e.g. a free tier of a mail
  provider.

## 4. Account deletion function

`supabase/functions/delete-account/index.ts` deletes the caller's files and auth user (all rows go
with it through `on delete cascade`). The service-role key it uses is provided by Supabase inside
the function — you do not copy it anywhere.

- **CLI:** `npx supabase functions deploy delete-account` (from `etoile/`, after `link`).
- **Dashboard:** Edge Functions → Deploy a new function → name `delete-account` → paste the file.

Keep "Verify JWT" on (default): only a signed-in user can call it, and only for themselves.

## 5. Values for the app

Dashboard → **Project Settings → API** (or "Data API" / "API Keys"):

| Variable                        | Where                                                             |
| ------------------------------- | ----------------------------------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`      | Project URL, `https://<ref>.supabase.co`                          |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | the **publishable** key (`sb_publishable_…`) or legacy `anon` key |

Put them into `etoile/.env.local` (git-ignored) for local builds:

```
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
```

For EAS builds add the same two as environment variables of the `preview` / `production`
environment (`eas env:create`, visibility "plain text" — they are public by design).

**Never** put the `service_role` / secret key into `.env.local`, EAS or the app.

## 6. Check security on the real project

With two test accounts (sign up twice in the app or create them in Authentication → Users, then
confirm):

```powershell
$env:EXPO_PUBLIC_SUPABASE_URL="https://<ref>.supabase.co"
$env:EXPO_PUBLIC_SUPABASE_ANON_KEY="sb_publishable_..."
$env:RLS_A_EMAIL="a@..."; $env:RLS_A_PASSWORD="..."
$env:RLS_B_EMAIL="b@..."; $env:RLS_B_PASSWORD="..."
npm run test:rls:live
```

It signs in as both through the public API (like the app), has B write a row into every table and
upload a file, and proves A cannot select, insert as B, update, take over by upsert, delete,
download, list or overwrite any of it. It removes what it created. See `docs/security-test.md`.

## 7. Optional: purge tombstones after 30 days

Database → Extensions → enable `pg_cron`, then in the SQL editor:

```sql
select cron.schedule('etoile-purge', '0 3 * * *', 'select public.etoile_purge_tombstones()');
```
