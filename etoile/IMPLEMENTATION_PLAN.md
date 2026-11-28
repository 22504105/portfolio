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
- [ ] Owner confirms `android.package` = `com.etoile.planner` (D-007) — before the first APK

## Phase 1b — Data layer

- [ ] Drizzle schema for all tables (common columns), generated migrations, runner on start
- [ ] Per-user DB client (guest now), clean switching with live-query remount
- [ ] Repositories: profiles, user_preferences, categories, tasks, habits, habit_logs — soft delete,
      version bump, `updated_at`, outbox entry in the same transaction, Zod at the boundary
- [ ] Domain: daily completion, habit scheduled day, streaks (all frequencies), completion rate
- [ ] i18next (en, ru, Russian plurals); move `src/i18n/en.ts` keys; theme preference to DB
- [ ] Add `expo-dev-client` before the first development APK

## Phase 1c — Onboarding, Today, first APK

- [ ] Onboarding (4 steps) saving to the DB; first launch → onboarding
- [ ] Today on real data: greeting, completion ring, tasks with Undo, habits, empty states
- [ ] Task and Habit quick-create forms; reminder fields hidden (`features.notifications`)
- [ ] Dev-only demo data in `etoile-demo.db`
- [ ] `docs/setup.md`, `docs/deployment.md` (EAS dev/preview APK, Gradle fallback, keystore backup)

## Phase 2 — Calendar and planner

- [ ] Month / week / day views, inbox, subtasks, drag reorder (own Reanimated implementation, D-004)
- [ ] Recurrence (tasks as series, events RRULE + exceptions, three edit modes, DST)
- [ ] Daily reflections; JSON backup export / validated restore

## Phase 3 — Studio

- [ ] Projects (list + Kanban, milestones, progress), notes (Markdown, autosave), journal, ideas
      with conversion, local image attachments

## Phase 4 — Goals, habits, reviews

- [ ] Goals (three progress methods), habits (all types, pauses, stats, heatmap), reviews

## Phase 5 — Finance

- [ ] Transactions, recurring transactions, budgets, savings goals, overview charts, CSV export

## Phase 6 — Supabase, accounts, sync

- [ ] Remote schema + RLS + storage policies, auth, guest → account, sync engine, two-account test

## Phase 7 — Notifications, lock, search, polish

- [ ] Local notifications, app/journal/finance lock, FTS5 search, full en/ru, a11y and performance

## Phase 8 — QA and release APK

- [ ] Full QA checklist, icon and splash, preview APK, install/update guide, CHANGELOG

## Phase 9 — iPhone

- [ ] Choose run path, bundle id and permission strings, iOS UI pass, notification limits, Face ID
