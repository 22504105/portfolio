# Implementation plan

One phase at a time; each phase ends with a report and a stop for review.

## Phase 0 — Environment and plan ✅

- [x] Inspect repo and environment (Node 24.18, npm 11.16, git 2.55, JDK 21 via `JAVA_HOME`,
      Android SDK `E:\AndroidSdk`, emulator AVD `examplanner`; no Docker)
- [x] Choose Expo SDK (58.1.0) and verify every library in the stack (`docs/decisions.md` D-005)
- [x] `docs/architecture.md`, `docs/database.md`, `docs/decisions.md`, this plan

## Phase 1a — Project shell ✅

- [x] Expo project, TypeScript strict, Expo Router (`src/app`)
- [x] ESLint (Expo flat config + Prettier, hex-colour rule), Prettier, Jest (`jest-expo`) + RNTL
- [x] CI: `.github/workflows/etoile.yml` (typecheck, lint, format, tests)
- [x] Theme tokens light + dark, Cormorant Garamond + Manrope, `useTheme` / `makeStyles`
- [x] Contrast unit test (all allowed pairs + quick-create badges, both themes)
- [x] UI components (spec §6.5) with light/dark, accessibility labels/roles/states, testIDs
- [x] Navigation shell: 4 tabs + centred "+", quick-create sheet (10 items → "In development" forms),
      profile and search from the header, editorial "In development" destinations
- [x] App identity in `app.config.ts`, `eas.json`, `.env.example`, `.gitignore`
- [x] Owner confirmed `android.package` = `com.evgeniy.etoile` (D-007)

## Phase 1b — Data layer ✅

- [x] Drizzle schema for all tables (common columns), generated migrations, runner on start
- [x] Per-user DB client (guest now), clean switching with live-query remount
- [x] Repositories: profiles, user_preferences, categories, tasks, habits, habit_logs — soft delete,
      version bump, `updated_at`, outbox entry in the same transaction, Zod at the boundary
- [x] Domain: daily completion, habit scheduled day, streaks (all frequencies), completion rate
- [x] i18next (en, ru, Russian plurals); move `src/i18n/en.ts` keys; theme preference to DB
- [x] Add `expo-dev-client` before the first development APK (done in Phase 1c)

## Phase 1c — Onboarding, Today, first APK ✅

- [x] Onboarding (welcome + 4 steps) saving to the DB; first launch → onboarding (D-025)
- [x] Today on real data: greeting with name, completion ring, schedule (timed tasks), tasks with
      Undo, habits (one tap / quantity stepper), empty states, "Coming in Phase N" sections (D-026)
- [x] Task and Habit quick-create forms (RHF + Zod); reminder fields hidden (`features.notifications`)
- [x] Dev-only demo data in `etoile-demo.db` (D-027), stripped from the production bundle
- [x] `docs/setup.md`, `docs/deployment.md` (EAS dev/preview APK, Gradle fallback, keystore backup)
- [ ] First EAS development / preview APK — owner runs `npx eas-cli build` (needs the Expo account)

## Phase 2 — Calendar and planner ✅

- [x] Month / week / day views (day = planner), overlapping / overnight / multi-day / DST layout
- [x] Tasks: details, edit, inbox, subtasks, drag reorder (own Reanimated implementation, D-004),
      reschedule (today / tomorrow / date / inbox) with Undo, duplicate, time slot from the inbox
- [x] Recurrence: own RRULE subset engine (D-030); tasks as series; events with exceptions and the
      three edit / delete modes
- [x] Project / goal deadline markers queried from their tables (empty until Phases 3–4)
- [x] Daily reflections with autosave and history; Today schedule shows events, Inbox link,
      upcoming deadlines
- [x] JSON export, backup to the device, validated restore with a safety copy (D-033)

## Phase 3 — Studio ✅

- [x] Projects: list, workspace (overview, tasks list + board, milestones, notes, files), progress
      by tasks or milestones, deadline in the calendar, project picker in the task form
- [x] Notes: Markdown editor with toolbar, read mode with tappable checklists, debounced autosave with
      status, pin / archive / duplicate / delete, tags, sort, search, project link (D-036)
- [x] Journal: reading layout, mood, tags, filters (mood, tag, this month, text), hide previews
- [x] Ideas: capture, types, conversion to note / task / project without duplication (D-037)
- [x] Local image attachments (photo picker → documents folder); Today quick note

## Phase 4 — Goals, habits, reviews ✅

- [x] Goals: three progress methods, milestones, linked tasks, complete / reopen / archive / delete,
      completed and archived list, quick-create and edit (D-038)
- [x] Habits: week grid in Progress, details with current / longest streak, completion, this week /
      month, month heatmap with navigation (doubles as history calendar), history, pause / resume,
      archive / restore, edit, delete with Undo
- [x] Reviews: daily / weekly / monthly from stored records with previous-period navigation
- [x] Today: habit circles open statistics (long press), deadlines open their goal / project
- [x] Streak tests for pauses, rest days, week start and time-zone day boundaries; migration 0001
      (`goals.completed_at`); Russian plurals on Hermes via `intl-pluralrules` (D-039)

## Phase 5 — Finance ✅

- [x] Money utility (minor units per currency, strict parsing, Intl formatting), totals per currency
- [x] Transactions: add / edit / delete with Undo, currency per record, payment method, filters
      (period, kind, category, currency) and search; default categories with icons
- [x] Recurring transactions with idempotent generation on app open (D-040)
- [x] Budgets (overall / per category, one currency), savings goals with contributions and
      withdrawals (never income/expenses), link to a personal goal
- [x] Overview per currency with SVG six-month chart and category split; reviews show money
- [x] Today "Month at a glance" with hide amounts; CSV export (UTF-8 BOM) via the share sheet

## Phase 6 — Supabase, accounts, sync ✅ (needs the owner's Supabase project to go live)

- [x] Remote schema generated from the local one (+ `server_updated_at`, LWW trigger, RLS on every
      table, private bucket with per-user policies, tombstone purge) — D-041
- [x] Deterministic ids for natural-key rows; sync engine (push with retry/backoff, pull by cursor,
      LWW + `sync_conflicts`, conflict copies for notes/journal, tombstones), status + Retry
- [x] Auth (sign up, confirm, sign in, reset, change password, log out keep/remove, delete account
      via Edge Function), session in SecureStore, one DB file per account — D-042
- [x] Guest → account: copy on sign-up, merge / keep separate on login; conflicts viewer in Data;
      attachment upload/download
- [x] Security test on real PostgreSQL in CI (270 checks) + live check script for the real project
- [ ] Live run against the owner's Supabase project (values and steps in `docs/supabase.md`)

## Phase 7 — Notifications, lock, search, polish

- [x] Local notifications (planner, channels, quiet hours, privacy, reconcile, budget alerts)
- [x] App / journal / finance lock with re-lock timeout
- [x] Settings screens, dashboard show/hide/reorder, pinned time zone (clock times and "today" too)
- [x] Global search: FTS5 for notes and journal, type filter, locks respected (D-043)
- [x] Full en/ru pass (no hard-coded UI strings; ru differs from en except intentional values)
- [x] Accessibility: screen reader labels, font scale 1.3 checked on a phone, reduce motion
- [x] Performance: FlashList for transactions and search; cold start ~0.9 s to first frame on a
      Samsung Note 10+ (release build)
- [x] Exact alarms (D-044), battery optimisation warning (D-045)
- [ ] App / journal / finance lock checked on a phone (needs the owner's fingerprint)

## Phase 8 — QA and release APK

- [x] Full automated run (tsc, eslint, prettier, jest 378, RLS 270) — no failures
- [x] Manual QA checklist (`docs/testing.md`) with the results of the phone check
- [x] App icon from design 33 (variant A), adaptive + themed; splash wordmark kept
- [x] Version 1.0.0; install / update guide and known limitations (`docs/deployment.md`)
- [x] Own release key created outside the repo, wired into local builds (D-046)
- [ ] Key uploaded to EAS and copied offline (owner)
- [ ] Preview APK built with EAS (owner runs it — uses the build quota)

## Phase 9 — iPhone

- [ ] Choose run path, bundle id and permission strings, iOS UI pass, notification limits, Face ID
