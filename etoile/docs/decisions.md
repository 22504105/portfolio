# Decisions

Decisions taken during development that are not fixed by the specification, or that deviate from
it with a reason. Newest last. "Spec" refers to the internal product specification; public
requirements are in `requirements.md`.

## D-001 — Expo SDK 58 (2026-11-28)

Latest stable SDK at initialisation: `expo@58.1.0` (SDK 58 stable since 2026-09-29), React Native
0.88.1, React 19.3, Reanimated 4.7, Gesture Handler 3.3, TypeScript 6.0. SDK 59 is not released.

## D-002 — Routes live in `src/app/` (2026-11-28)

The spec's tree shows `app/` at the project root. The SDK 58 template and Expo Router default to
`src/app/` when a `src/` folder exists, and the spec allows adapting to Expo Router requirements.
Route files stay thin and re-export screens from `src/features/*`.

## D-003 — Tabs from `expo-router/js-tabs` with a custom tab bar (2026-11-28)

SDK 58 deprecates `Tabs` from the `expo-router` root in favour of `expo-router/js-tabs`; native tabs
(`expo-router/native-tabs`) cannot host the centred quick-create button the approved design needs.
`src/components/layout/TabBar.tsx` renders the five slots and emits the same `tabPress` /
`tabLongPress` events as the default bar.

## D-004 — Drag reordering: own Reanimated implementation instead of `react-native-draggable-flatlist` (2026-11-28)

Library replacement rule (spec §4). `react-native-draggable-flatlist@4.0.3` was last published in
May 2025 and declares `react-native-reanimated >= 2.8`; it predates Reanimated 4 / worklets and
Gesture Handler 3. Reordering (Phase 2 tasks, Phase 3 Kanban) will be a small Reanimated + Gesture
Handler implementation. Not installed.

## D-005 — Package compatibility check (Phase 0) (2026-11-28)

| Package                                                                                                                                                                                              | Version                | Status                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------- |
| expo-router                                                                                                                                                                                          | 58.0.33                | SDK package                                                                               |
| expo-sqlite, expo-crypto, expo-localization, expo-notifications, expo-local-authentication, expo-haptics, expo-file-system, expo-sharing, expo-document-picker, expo-image-picker, expo-secure-store | SDK 58 line            | SDK packages, installed with `npx expo install` when their phase starts                   |
| drizzle-orm / drizzle-kit                                                                                                                                                                            | 0.45.4 / 0.31.11       | peer `expo-sqlite >= 14` ✓ (Phase 1b)                                                     |
| zustand                                                                                                                                                                                              | 5.1.0                  | peer `react >= 18` ✓ (installed)                                                          |
| @tanstack/react-query                                                                                                                                                                                | 5.108.4                | peer `react ^18 \|\| ^19` ✓ (Phase 6)                                                     |
| react-hook-form + @hookform/resolvers + zod                                                                                                                                                          | 7.92.0 + 7.0.9 + 4.6.7 | `zod ^3.25 \|\| ^4` ✓ (Phase 1c)                                                          |
| @gorhom/bottom-sheet                                                                                                                                                                                 | 5.2.14                 | ✗ replaced after the emulator check, see D-012                                            |
| @shopify/flash-list                                                                                                                                                                                  | 2.3.3                  | no RN version cap ✓ (Phase 2)                                                             |
| react-native-draggable-flatlist                                                                                                                                                                      | 4.0.3                  | ✗ replaced, see D-004                                                                     |
| lucide-react-native + react-native-svg                                                                                                                                                               | 1.82.0 + 15.16.0       | peer svg `^15` ✓ (installed)                                                              |
| @expo-google-fonts/cormorant-garamond, /manrope                                                                                                                                                      | 0.4.1 / 0.4.3          | ✓ (installed)                                                                             |
| date-fns + @date-fns/tz                                                                                                                                                                              | 4.4.0 + 1.5.0          | pure JS ✓ (Phase 1b)                                                                      |
| rrule                                                                                                                                                                                                | 2.8.1                  | pure JS, last release 2023; works, but unmaintained — watch in Phase 2 (DST tests decide) |
| i18next + react-i18next                                                                                                                                                                              | 27.2.10 + 18.0.3       | peer TypeScript `^5 \|\| ^6 \|\| ^7` ✓ (Phase 1b)                                         |
| @react-native-community/datetimepicker                                                                                                                                                               | SDK-pinned             | ✓ (installed)                                                                             |
| @react-native-community/netinfo                                                                                                                                                                      | SDK-pinned             | Phase 6                                                                                   |
| jest-expo + jest                                                                                                                                                                                     | 58.0.16 + 30.5.2       | ✓                                                                                         |
| @testing-library/react-native                                                                                                                                                                        | 14.1.0                 | needs `test-renderer`; `render` and `fireEvent` are async                                 |

Only packages used by Phase 1a are installed now; the rest are added by `npx expo install` in their
phase so `expo-doctor` stays clean and nothing unused ships.

## D-006 — Temporary `t()` before i18next (2026-11-28)

All UI strings already live in `src/i18n/en.ts` and are read through `t(key, params)`. Phase 1b
replaces the implementation with i18next (en + ru, plurals) behind the same signature.

## D-007 — `android.package` = `com.evgeniy.etoile` (2026-11-28)

Chosen by the owner instead of the spec's proposal `com.etoile.planner` (the author does not own
the `etoile` name). Permanent once an APK is installed — never change it. The same value is used for
`ios.bundleIdentifier` (Phase 9 may revisit only the iOS id, before any iOS install).

## D-008 — Reanimated mock for Jest (2026-11-28)

`react-native-reanimated/mock` (4.7) initialises the native worklets runtime and crashes under
jest-expo. `tests/mocks/reanimated.ts` stubs only the APIs the app uses; extend it when needed.

## D-009 — TypeScript 6 test types (2026-11-28)

TypeScript 6 no longer auto-includes `@types/*`; `tsconfig.json` lists `"types": ["jest"]`.

## D-010 — CI workflow at the monorepo root (2026-11-28)

The app lives in `etoile/` of the portfolio monorepo, so the workflow is
`.github/workflows/etoile.yml` (path filter `etoile/**`) instead of `etoile/.github/workflows/ci.yml`.

## D-011 — Theme preference in Zustand until Phase 1b (2026-11-28)

Light / dark / system can be switched in Profile now (needed to review both themes). It is kept for
the session only; Phase 1b stores it in `user_preferences.theme`.

## D-012 — Own bottom sheet instead of `@gorhom/bottom-sheet` (2026-11-28)

Library replacement rule (spec §4). On the emulator `@gorhom/bottom-sheet@5.2.14`'s
`BottomSheetModal` received `present()` but never rendered — with dynamic sizing and with fixed
snap points — on RN 0.88 / Reanimated 4.7 / Gesture Handler 3.3. `src/components/ui/BottomSheet.tsx`
is now a small own implementation: React Native `Modal` + Reanimated slide/fade + a Gesture Handler
pan on the handle (drag down to close), backdrop tap and Android back close it, height follows the
content, reduce-motion respected. The package was uninstalled.

## D-013 — Windows native builds need long paths and CMake ≥ 3.31 (2026-11-28)

Gesture Handler's codegen produces object paths of ~345 characters (≥ 278 even from a drive root),
over Windows' 260-character limit; `ninja` 1.10 from the default CMake 3.22.1 cannot handle them.
Required on the build machine: `LongPathsEnabled = 1` (admin, once) and CMake 3.31.6 from the SDK
manager (ships `ninja` 1.12.1), selected with `cmake.dir` in `android/local.properties`. The
`android/` folder is generated and git-ignored, so `local.properties` must be re-created after
`npx expo prebuild --clean`. EAS cloud builds (Linux) are not affected.

## D-014 — One shared tab-label size (2026-11-28)

`adjustsFontSizeToFit` shrank each tab label separately, so at 360 dp / 1.3× "TODAY" and "CALENDAR"
had different sizes. `tabLabelSize()` computes one size for all labels from the slot width, the
font scale and the longest label (12 sp → 10 sp, then truncation), unit-tested.

## D-015 — Bottom sheet rises above the keyboard (2026-11-28)

Checked on the emulator with a text field in the sheet: a React Native `Modal` window is not
resized for the keyboard on Android edge-to-edge, so the keyboard covered the whole sheet. The sheet
now listens to keyboard show/hide and pads its bottom by the space the keyboard really covers
(`screen height − keyboard screenY`; Android's reported height excludes the navigation bar under the
keyboard). Verified: field and Save button fully visible above Gboard.

## D-016 — Section tabs and an Overview section in Studio and Progress (2026-11-28)

The approved screens (10-studio-overview, 17-progress-overview) switch sections with a scrolling row
of plain labels (selected = Rosewood Deep pill) and start with "Overview". `SectionTabs` implements
that; `SegmentedControl` stays for short fixed choices (calendar Month / Week / Day). Overview pages
are "In development" until Phases 3 and 4.

## D-017 — Development-only component gallery (2026-11-28)

`/dev/components` (redirects to Today in release builds) shows the components for comparison with
29-components and hosts a bottom sheet with a text field for the keyboard check. No user data.

## D-018 — Native splash = ÉTOILE ✦ wordmark; no black screen in release (2026-11-28)

Checked by recording a cold start of a release build (bundle embedded) frame by frame: launcher →
cream splash → Today, no black frame. The black screen seen earlier happens only in development
builds while the JS bundle downloads from Metro. The template's placeholder splash icon was replaced
with the wordmark from 02-splash (`assets/images/splash-wordmark*.png`, light and dark), sized to stay
inside Android 12's circular splash-icon mask (`imageWidth: 240`). The root layout keeps the native
splash until both font families are loaded (`preventAutoHideAsync` → `hideAsync`). The launcher icon
is still the template placeholder until Phase 8 (spec §23).

## D-019 — Migrations bundled as a TypeScript module (2026-11-28)

`drizzle-kit generate` writes SQL to `src/db/migrations/sql`; `scripts/build-migrations.mjs` bundles
it into `src/db/migrations/bundle.ts` (`npm run db:generate` does both). Metro cannot import `.sql`
without extra Babel plugins, and the same bundle feeds the test database, so the app and the tests
run identical SQL. `runMigrations()` uses Drizzle's sync dialect, which applies all pending
migrations in one transaction and rolls back on error (tested).

## D-020 — Repository tests on better-sqlite3 (2026-11-28)

expo-sqlite is native and does not run in Jest. Repositories are typed against Drizzle's sync SQLite
database, which both expo-sqlite and better-sqlite3 satisfy, so tests run the real repositories on
an in-memory better-sqlite3 database with the app's migrations and foreign keys on. Dev dependency
only; nothing of it ships in the app.

## D-021 — Join tables have their own id (2026-11-28)

`note_tags` and `journal_entry_tags` carry the common sync columns (id, user_id, timestamps,
deleted_at, version) plus a unique (note, tag) index, instead of a bare composite primary key, so
removing a tag syncs as a tombstone like every other change (spec §19.2 allows improvements).

## D-022 — Habit rules where the spec leaves room (2026-11-28)

- **Weekday bitmask:** bit i = JS weekday i (0 = Sunday … 6 = Saturday). `week_start` uses the same
  numbering (default 1 = Monday).
- **"N times per week" on Today (`isDue`):** listed while the week's target is not met, and still
  listed on a day it was done (so it can be undone).
- **Weekly target with pauses / mid-week start:** target = min(N, eligible days that week); a fully
  paused week is skipped, not failed.
- **Completion rate for weekly habits:** per week min(done, target) ÷ target; the week containing
  today counts only what is already done, so an unfinished week never lowers the rate (mirrors the
  streak rule "does not break while in progress").
- Daily completion and completion rate return `null` instead of 0 when nothing is scheduled.

## D-023 — i18n dictionaries in TypeScript (2026-11-28)

`src/i18n/en.ts` and `ru.ts` instead of JSON: keys are type-checked at every `t()` call; a test
checks that both languages have the same keys and that Russian plural groups define one / few /
many / other. A language change remounts the tree (languages change rarely; every string updates).
Theme and language are stored in `user_preferences` and applied before the native splash hides.

## D-024 — Forms: React Hook Form + Zod, outside the React Compiler (2026-11-28)

Task and habit forms use React Hook Form with `zodResolver` (spec §4). Form schemas
(`taskFormSchema`, `habitFormSchema` in `src/validation`) reuse the repository rules (title, day,
HH:MM); small pure functions (`src/features/tasks/taskValues.ts`, `src/features/habits/habitValues.ts`)
turn form values into repository input, which the repository validates again. React Hook Form keeps
mutable state the React Compiler cannot track, so both form components start with `'use no memo'`
and read values with `useWatch` / `Controller` only.

## D-025 — Onboarding details (2026-11-28)

- The draft and the current step live in a Zustand store (`src/stores/onboarding.ts`): choosing a
  language applies it at once (stored in `user_preferences.language`), which remounts the tree
  (D-023); the store keeps the step and the answers.
- Everything else is saved only on "Start using ÉTOILE" (`completeOnboarding`), with `onboarded_at`
  written last, so an interrupted save simply shows onboarding again. Repeating it creates no
  duplicates (categories are unique per user, scope and name).
- Interests create **project, idea and task** categories (spec: project/idea; task added so the
  task form's category picker is useful from day one). The habit form's five categories from the
  approved design (Wellness, Study, Creative, Health, Personal) are created as defaults. Names are
  written in the onboarding language and are the user's data afterwards.
- Planner hours use two hour steppers instead of the mock's single slider (exact values, large
  fonts, adjustable for screen readers). Currency offers EUR, USD, GBP, RUB, BYN, TRY.
- Routing: `(tabs)/_layout` redirects to `/onboarding` while `onboarded_at` is empty; the native
  splash stays until preferences are read, so the redirect is not visible.

## D-026 — Today in Phase 1c (2026-11-28)

- Schedule shows **timed tasks** in time order; events join in Phase 2. Tasks shows untimed tasks
  in manual order (`arrangeTodayTasks`). Cancelled tasks are neither shown nor counted.
- Upcoming deadlines (Phases 3–4), Quick note (Phase 3, it creates a note) and Month at a glance
  (Phase 5) render an honest "Coming in Phase N" line, not placeholder data. Hiding and reordering
  sections (`dashboard_layout`) is Phase 7.
- Write actions live in `src/features/today/actions.ts` (tested against SQLite): completing a task
  or toggling a "done" habit gives haptic feedback and an Undo toast; count / duration habits open a
  stepper sheet that writes once on Save / Mark complete / Clear (no row per tap).
- Reads use live queries (`src/db/live.ts`), so any write through a repository updates Today.

## D-027 — Demo data: separate file, development builds only (2026-11-28)

`prepareDemoDatabase()` opens `etoile-demo.db` on its own, seeds it once (`seedDemoData`) and closes
it; then the provider switches to the demo owner (live queries remount). Demo mode lasts until
"Back to my data" or an app restart — start-up always opens the user's own file. Profile requires the
section behind an **inline** build-time condition (`__DEV__ || process.env.EXPO_PUBLIC_APP_ENV ===
'development'`) so Metro drops the module and the seed from the preview bundle (verified: the
production export contains none of the sample titles). `APP_ENV` now defaults to `production`
when the variable is unset, so a release built without it never shows development tools.

## D-028 — Habit icon and colour stored as keys (2026-11-28)

`habits.icon` stores a key (`book`, `water`, …) and `habits.color` a theme token name (`sage`,
`rosewood`, …) from `src/features/habits/appearance.tsx`, never a hex value, so light and dark
themes resolve the real colour. Unknown keys render nothing / fall back to `sage`.

## D-029 — Quick-create forms as full-screen modal pages (2026-11-28)

The mocks draw Task and Habit as tall bottom sheets over the dimmed screen. The forms are long
(the habit form scrolls), use the keyboard and open native date/time dialogs, which our own
`Modal`-based sheet (D-012) handles poorly; they are modal stack pages (`create/[kind]`) with the
mock's header (Cancel · serif title · Save) instead. Android back = Cancel.

## D-030 — Own recurrence engine for a fixed RRULE subset instead of `rrule` (2026-11-28)

Library replacement rule (spec §4, D-005 noted `rrule` 2.8.1 is unmaintained since 2023). The forms
produce only `FREQ` (daily / weekly / monthly / yearly), `INTERVAL`, `BYDAY` (weekly),
`BYMONTHDAY` (monthly task series), `COUNT` or `UNTIL` (a local date). `src/domain/recurrence.ts`
parses and writes exactly that subset and expands it on **wall-clock dates in the event's IANA
zone** with `@date-fns/tz`, converting each occurrence to UTC separately, so a weekly 09:00 event
stays at 09:00 across DST (tested for Berlin spring and New York autumn). Anything outside the
subset parses as "does not repeat" instead of guessing. `rrule` is not installed.

- Months without the start's day (31st, 29 Feb) are skipped for events (RFC 5545 behaviour) but
  clamped for task series (a monthly task "on the 31st" happens on 30 April and returns to the 31st
  via `BYMONTHDAY`).
- Task series: completing an occurrence creates the next one (same `series_id`, `COUNT`
  decremented) and returns its id so Undo removes it (spec §5.5).
- "This and following" ends the old series with `UNTIL` = the day before (or splits `COUNT`) and
  starts a new series; "all events" with a new time keeps the series' first day and takes the new
  wall-clock time and length (works across DST and when switching all-day on or off).

## D-031 — All-day events are plain dates stored as UTC midnights (2026-11-28)

`events.start_at` / `end_at` are timestamps, but an all-day event is date-only (spec §5.5): it is
stored as `YYYY-MM-DDT00:00:00.000Z` with an **exclusive** end (a one-day event ends at the next
midnight) and expanded in UTC, so it shows on the same dates in every time zone. The event keeps
its `timezone` for when it is switched back to a timed event.

## D-032 — Live reads across tables: `useRepoQuery` (2026-11-28)

The calendar combines events, exceptions, tasks and deadlines and expands recurrence in code, which
one `useLiveQuery` select cannot express. `useRepoQuery(tables, read, deps)` re-runs a synchronous
repository read whenever one of the listed tables changes (the same expo-sqlite change events
`useLiveQuery` uses). Writes still go only through repositories.

## D-033 — JSON backup format and restore (2026-11-28)

`src/services/backup.ts`: `{ format: 'etoile-backup', formatVersion: 1, schemaVersion, appVersion,
exportedAt, tables }` with every not-deleted row of every synced table. Validation before anything
is touched: JSON, our format, not from a newer app (format or migration count), only known tables
and columns, unique string ids, required tables present. Restore runs in **one transaction**
(`PRAGMA defer_foreign_keys`, delete children then parents, insert parents then children, owner
rewritten to the current user) and rolls back completely on any error (tested). The sync outbox is
cleared: the first sync of Phase 6 pushes the restored data as a whole. Before replacing, the
screen saves the current data to `documents/backups/etoile-before-restore-*.json` and offers to
share it. "Export all data (JSON)" writes the same format and opens the share sheet.

## D-034 — Calendar interactions (2026-11-28)

- Month: tapping a day opens the day view (spec §11.1); the agenda under the grid lists the selected
  day (approved design 04).
- Week and day: tapping an empty slot opens "New event" at that half hour. Tasks get a time slot from
  the task form or the Inbox "Plan" action; dragging between days or into the grid is not part of
  this phase.
- A timed task without an end is drawn with its estimate, or 30 minutes.
- Drag reordering (own `ReorderableList`, D-004) in the Inbox and in subtasks; every row also offers
  "Move up / Move down" accessibility actions. Today keeps the manual order shared with the day view.

## D-035 — Format wall times and plain dates in UTC (2026-11-28)

Found on the emulator (Europe/Minsk): the planner hours 06:00–23:00 were shown as 05:00–22:00. The
clock was formatted from a local `Date` on 1 January 2000, when Minsk was UTC+2; `Intl` applied that
historical offset while Hermes' `Date` used today's +3. Wall times (`formatClock`) and plain dates
(`formatDay`, weekday and month names) are now built with `Date.UTC` and formatted with
`timeZone: 'UTC'`, so no zone rule can shift them; time pickers build their `Date` on today's date.
Instants (event and task times) still format in the device zone. Date formatting lives in
`src/features/calendar/dateFormat.ts` (no navigation imports, safe for any module).

## D-036 — Notes: Markdown in a plain TextInput, autosave controller (2026-11-28)

- Editor (spec §5.7): multiline `TextInput` + toolbar (`applyFormat` in `src/domain/markdown.ts`):
  bold / italic wrap or unwrap the selection; heading, bullet, numbered and checklist set, replace or
  remove the prefix of every selected line; Enter at the end of a list item continues the list, Enter
  on an empty item ends it. Read mode parses the same subset and makes `- [ ]` items tappable.
- Found on the emulator: tapping a toolbar button while Gboard is still composing a word lost the
  change (the keyboard re-sent the word over it). The toolbar now blurs the input first (which
  commits the composition) and applies the format a moment later to the committed text.
- Autosave (spec §12.2): `createAutosaver` (pure, tested with fake timers) debounces 800 ms and saves
  at once on flush; `useAutosave` flushes on screen blur, app background and unmount. A failed save
  keeps the text and retries. A note or journal entry left empty is removed when you leave it, so
  "New note" never leaves blank rows behind. A late save after delete does not resurrect the row.

## D-037 — Studio details (2026-11-28)

- Project tasks are ordinary `tasks` rows with `project_id` (spec §12.1); the task form gets a project
  picker. The simple board groups tasks by status (To do / In progress / Completed); a card moves to
  the neighbouring column with its ‹ › buttons, and the list view reorders by drag (D-004). Dragging
  cards between columns is not implemented: the buttons are exact and accessible.
- Project categories: the spec defaults are created the first time the project form opens and the
  user has no project categories (onboarding interests may already have created some).
- Tags are shared by notes and journal entries (one `tags` table), matched case-insensitively and
  sorted alphabetically in code (SQLite sorts by byte value).
- Idea conversion creates the note / task (Inbox) / project, links it and archives the idea in one
  repository call; converting again returns the existing link (no duplicates).
- Attachments: images from the system photo picker (no storage permission on Android 13+) are copied
  to `documents/attachments/<uuid>.<ext>`; rows store the local URI. Removing an attachment is a soft
  delete with Undo; the file stays on disk until a cleanup pass (Phase 8) and upload comes with
  Phase 6. JSON backups (D-033) contain the attachment rows, not the image files.
- Journal "hide previews" is the existing `user_preferences.hide_journal_previews`; the journal lock
  arrives with app lock in Phase 7.

## D-038 — Goals, habits and reviews (2026-11-28)

- Goal progress (`src/domain/goals.ts`): manual → stored percent; numeric → clamp(current ÷ target);
  milestones → completed ÷ total; a linked savings goal (Phase 5) overrides the method. With no
  target or no milestones the progress is "not recorded yet" (null), never a fake 0 %.
- `goals.completed_at` (migration 0001, additive) records when a goal was completed: reviews count
  goals achieved in a period and the completed archive is ordered by it. Reopening clears it.
  Backups made before the migration (schema 1) still restore; their goals get `completed_at = null`.
- Linked tasks are ordinary task rows with `goal_id` (one source of truth); "Link a task" offers
  open tasks without a goal. Milestones of a goal are `goal_milestones`, separate from project
  milestones.
- Habit pause = a `habit_pauses` row with an open end; Resume closes it the day before resuming (a
  pause that started today disappears). If today is already completed when the user pauses, the
  pause starts tomorrow (`pauseStartDay`), so pausing never hides a done day or resets the streak.
- Statistics reuse the D-022 streak rules: this week / this month / overall completion are
  completed ÷ scheduled occurrences; the month heatmap classifies days as done, partly done, open,
  rest day, paused, before start or future. Open (missed) days are shown neutrally, never as
  failures; the history calendar is the heatmap itself (tap a past day to mark or log it).
- Reviews (`src/domain/reviews.ts`) are built only from stored records: tasks completed in the
  period (by `completed_at`, local day bounds), tasks per project, habit completion per habit and
  combined, goals completed, reflections (average mood + a few quotes) and the deadlines of the next
  seven days. No score. Money appears with Phase 5 and the review says so. Day / week / month
  periods follow the week-start preference; the next arrow stops at the current period.
- Today: long-press a habit circle opens its statistics (also exposed as an accessibility action);
  upcoming project and goal deadlines open their screens.

## D-039 — `intl-pluralrules` polyfill (2026-11-28)

Hermes (the JS engine of the app) has no `Intl.PluralRules`. Without it i18next silently falls back
to the `other` form, so Russian showed "5 дня" / "0 дня" instead of "5 дней" / "0 дней" on the
device while the Node-based tests passed. `intl-pluralrules` (MIT, no dependencies, the polyfill the
i18next docs recommend for React Native) is imported first in `src/i18n/index.ts`; it only installs
itself when the engine lacks the API. A unit test removes `Intl.PluralRules` and checks the Russian
categories through the polyfill.

## D-040 — Finance (2026-11-29)

- Money utility (`src/domain/money.ts`): a currency table gives minor digits (EUR 2, JPY 0, …).
  Input accepts one decimal separator ("." or ","), spaces as thousands separators and at most the
  currency's digits; anything else ("1,234.50", "12.345" in EUR, "1.5" in JPY) is rejected, never
  guessed. Display goes through `Intl.NumberFormat`; inputs show the UI language's separator.
- Totals are always per currency (`totalsByCurrency`); the overview shows one currency at a time
  (preferred first, chips to switch), Today and reviews list every currency separately. Nothing is
  converted. The monthly figure is "Net this month" (income − expenses).
- Savings contributions/withdrawals live in `savings_entries`, never in `transactions`, so they can
  never reach income/expense totals. A withdrawal above the saved amount is refused (UI and repo).
  A savings goal linked to a personal goal keeps the link on both sides and feeds its progress.
- Recurring transactions: a template with an RRULE (weekly / monthly / yearly from the form).
  `generateDue(today)` runs on app open and on return to foreground (`RecurringBridge`); it skips
  occurrence dates already stored — including deleted ones, so a deleted occurrence stays deleted —
  and the unique (recurring_id, occurrence_date) index is the last guard. A long-untouched template
  generates at most 400 rows per run. Monthly on the 29th–31st skips short months (RFC 5545), like
  events. Stop = `active = false`; generated rows stay.
- Budgets: monthly, overall or per category, exactly one currency; states ok (< 80 %), near
  (≥ 80 %), over (> 100 %). The 80 / 100 % notifications arrive with Phase 7.
- Default income/expense categories (SPEC §14.1) are created with localized names and an icon key
  the first time finance is used (`ensureFinanceCategories`), like project categories (D-037).
- CSV (`src/domain/csv.ts`): UTF-8 BOM, CRLF, decimal strings, one currency column, quoted fields;
  cells starting with `= + - @` are prefixed with `'` (spreadsheet formula injection). Type and
  payment method are exported as stable keys (`income`, `card`) so files stay machine-readable;
  headers follow the UI language. The file goes to the cache folder and the system share sheet; the
  `Exporter` interface keeps other formats possible.
- Hide amounts uses the existing `user_preferences.hide_amounts`; the eye on Today and on the
  finance overview toggles it, and every amount then reads "•••".
- Charts are plain `react-native-svg` (six-month bars) and Views (category bar) — no chart library.

## D-041 — Sync design (2026-11-29)

- **One schema, generated.** `supabase/migrations/*_etoile_init.sql` is generated from the Drizzle
  schema (`src/sync/remoteSchema.ts`, `npm run supabase:schema`); a unit test fails if the committed
  file differs. Row conversion (`src/sync/columns.ts`) uses the same column metadata.
- **Server types:** `id`, `user_id` are `uuid` (`user_id` → `auth.users` on delete cascade, default
  `auth.uid()`); `*_at` are `timestamptz` (normalised back to `toISOString()` on pull, so string
  comparison stays exact); day columns are `date`; minor amounts `bigint` with `> 0` checks; enums
  become `check` constraints. Other references stay `text` **without foreign keys**, so the server
  never rejects a push because of order; the app keeps referential integrity.
- **Deterministic ids for natural keys** (`src/domain/uuid.ts`, UUID v5): preferences and profile
  (per user), notification settings, categories (scope + name), tags (name, case-insensitive),
  reflections (date), habit logs (habit + day), event exceptions, note/journal tags and generated
  recurring transactions. The same row created on two devices therefore has the same id and merges
  by last-write-wins instead of failing a unique index; the server has no natural-key unique
  indexes (they could only block a device's whole outbox). If the derived id is already taken
  locally (a renamed category's old name reused), a random id is used.
- **Last-write-wins** by the client's `updated_at`, enforced twice: the server trigger keeps the
  newer row when an older write arrives (and bumps `server_updated_at` so every device pulls the
  winner); the engine compares what the server returned with what it sent. A losing local version
  is never silently dropped: it goes to `sync_conflicts`, or — for notes and journal entries — into
  a visible "conflict copy" (a new row that syncs). Owner and id can never change on the server.
- **Push:** outbox entries collapsed to the current row per (table, id), upserted per table in
  chunks of 200; entries are deleted only after the server confirmed them (retries are idempotent).
  Retryable errors (network, timeouts, 429, 5xx) stop the push and back off 2 s → 5 min; a
  permanent error (4xx, constraint) is isolated row by row and the row is set aside in
  `sync_conflicts` as "refused", so one bad row never blocks sync.
- **Pull:** per table, rows with `server_updated_at` after the cursor (re-reading a 2 s overlap so
  rows committed late are not missed; re-applying is idempotent), 500 per page, one transaction per
  page; pulled rows never enter the outbox.
- **Triggers:** opening the account file, app foreground, network reconnect (NetInfo), local writes
  (outbox change listener, debounced 3 s), manual Retry. Status: Synced · Syncing · Offline · Sync
  failed; a guest shows "saved on this device".
- **Restore while signed in:** restored rows are re-stamped as the newest versions and queued; pull
  cursors are reset. A restore never deletes cloud data — rows created after the backup come back.
- **Attachments:** uploaded to the private bucket at `<user id>/<attachment id>.<ext>` after the row
  exists; `storage_path` syncs; other devices download missing files into the documents folder and
  set `local_uri` locally (a device path, written without an outbox entry).
- **Tombstones** sync as ordinary updates; `etoile_purge_tombstones()` hard-deletes them after 30
  days on the server (schedule with pg_cron, optional).

## D-042 — Accounts and guest data (2026-11-29)

- Supabase Auth, email + password, email confirmation on, PKCE flow; verification and reset links
  open the app (`etoile://auth-callback`, `etoile://reset-password`) and are exchanged for a session
  on the device that asked for them. The session is stored in SecureStore, split into 1.8 KB chunks
  (SecureStore's value limit is about 2 KB; a session is larger). `src/account/AuthProvider.tsx` is
  the only place that knows Supabase — Google / Apple sign-in can be added there.
- Without `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` the app is exactly the
  local app; account screens say accounts are not set up (no dead buttons).
- One file per owner (SPEC §5.2): the database provider is keyed by the account, so signing in or
  out remounts the app on the other file. Logout asks: keep this account's data on the phone or
  remove it (the file is deleted after it is closed).
- **Sign-up from guest:** the guest data is copied into the new account at the first sign-in (the
  sign-up marks the user id in SecureStore), with the account's ids for natural-key rows and
  references rewritten; everything is queued; the guest file is deleted only after the first
  successful full push.
- **Existing account + guest data:** after the first successful pull (so the account's own
  preferences and categories are known), a dialog asks "Merge into this account" or "Keep
  separate" — never silent; Android back = keep separate. The choice is stored in the account file.
  Merge keeps the account's preferences and profile; same-named categories and tags become one.
- **Account deletion:** Edge Function `delete-account` identifies the user from their JWT, removes
  their files, then deletes the auth user (rows cascade). The service-role key exists only inside
  the function on Supabase. The app then signs out and deletes the account's local file.
- **Security test:** no Docker on the build machine, so `npm run test:rls` runs the real migration
  on embedded PostgreSQL with a Supabase shim and checks every table and the bucket (also in CI);
  `npm run test:rls:live` repeats the checks through the public API on the real project.

## D-043 — Global search and the working time zone (2026-11-29)

- **Search (SPEC §15):** note and journal text is indexed by SQLite FTS5 (`notes_fts`,
  `journal_fts`, migration 0002, `unicode61 remove_diacritics 2` — case-insensitive in Cyrillic and
  Latin). Triggers keep the index in step with inserts, edits, soft deletes and restores; sync's
  upsert fires the update trigger, so pulled rows are indexed too. The FTS tables are local only
  (not synced, not in backups — they are rebuilt from the rows).
- Short fields (titles, names, descriptions, category names) are matched in JS with
  `toLocaleLowerCase`, because SQLite `LIKE` / `lower()` fold only ASCII ("Эссе" must find
  "эссе"). Volumes are personal (hundreds to a few thousand rows), so this stays fast.
- Every word of the query must match (as a prefix in FTS). User input is quoted before it reaches
  `MATCH`, so FTS syntax (`NEAR`, `OR`, `col:`) is plain text. At most 20 results per type.
- **Locks:** while the journal or finance lock is on, journal / transactions are not queried at
  all; the group shows "Unlock to search …" with no count (a count would leak). "Hide journal
  previews" hides journal excerpts in results. Ideas have no screen of their own: a result opens
  Studio → Ideas.
- **Working time zone:** the zone pinned in Language & region now drives clock times
  (`isoToHhmm`, `localToIso`) and the default of `localDay` ("today"), not only calendar day
  bounds. Before, an event could be placed on the pinned zone's day but shown at the device's
  clock time. The zone lives in `domain/dates.ts` (`setWorkingTimeZone`), set by
  `config/timezone.ts`; null follows the device clock exactly as before.

## D-044 — Exact alarms for reminders (2026-11-29)

- expo-notifications schedules an exact alarm only when `AlarmManager.canScheduleExactAlarms()` is
  true; otherwise Android 12+ fires reminders inexactly (minutes late, more in Doze). A planner's
  "10 minutes before" must arrive on time, so the manifest asks for `USE_EXACT_ALARM` (Android 13+,
  granted at install) and `SCHEDULE_EXACT_ALARM` (Android 12).
- Google Play allows `USE_EXACT_ALARM` only for calendar / alarm apps (ÉTOILE would qualify); the
  APK is sideloaded (SPEC: no Play Store), so the policy does not apply now. Revisit if Play ever
  becomes a target.
- Delivery is still best effort: battery optimisers can drop alarms (help text in Settings →
  Notifications). Never promise delivery.

## D-045 — Battery optimisation warning (2026-11-29)

- Checked on the owner's Samsung (One UI, Android 12): with battery optimisation on, the app is
  frozen about a minute after going to the background (`FreecessController`), and an exact alarm
  due meanwhile is deferred ("Deferring alarm … due to freecess"). On the next app start the
  reconciliation cancels it as past — the reminder is lost. A deferred alarm can also be released
  much later (seen 17 minutes late for an already deleted event). With the app exempted, the same
  test fired at the exact minute.
- The app does not change the setting itself. When optimisation applies (`expo-battery`
  `isBatteryOptimizationEnabledAsync`), Settings → Notifications shows "Reminders may be late"
  with **Allow background work**, which opens the system prompt
  (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` via `expo-intent-launcher`; falls back to the
  optimisation list, then app settings). Setting a reminder shows the same hint as a toast, once
  per app run. The state is re-checked when the app returns to the foreground.
- Google Play restricts the direct prompt permission; the APK is sideloaded (as D-044).

## D-046 — Version 1.0.0 and the release signing key (2026-11-29)

- The first build for everyday use is **1.0.0** (was 0.1.0 during development).
- **Signing key (owner chose option (b), 2026-11-29):** which key signs release APKs. The phone now runs a local build
  signed with the generated `android/app/debug.keystore` — not acceptable for releases (the file
  is regenerated by `expo prebuild --clean` and is the same public debug key everywhere). Options:
  (a) EAS generates and stores the keystore on the first `preview` build, backup downloaded with
  `eas credentials`; (b) create our own keystore with `keytool`, keep it outside the repo, upload
  it to EAS — then EAS and local builds share one key. Recommended: (b), so local builds stay
  possible without the EAS quota. Either way the switch from the debug-signed build needs one
  uninstall; the data comes back through sync or the JSON backup (`docs/deployment.md` §8).
- **Done:** `E:\Secure\etoile\etoile-release.jks` (PKCS12, RSA 4096, alias `etoile`, 30 years,
  SHA-256 `F5:40:72:C7:…:B4:E5:CD`), passwords next to it, signing values in the user Gradle
  properties; `plugins/withReleaseSigning.js` wires them into every prebuild. The owner uploads the
  same file to EAS and keeps an offline copy (`docs/deployment.md` §3–4).

## D-047 — Profile name and per-user default rows (2026-11-29)

- **Bug (owner):** the name typed during onboarding did not show in Profile after signing in, and
  a changed name did not always stay.
- **Causes:** (1) a newly opened account file created the default profile and preferences rows
  with the current time and queued them; sync pushes before it pulls, and last-write-wins let these
  empty defaults overwrite the account's real name and preferences on the server. (2) Signing into
  an existing account with no other guest data imported nothing, so the onboarding name was lost.
  (3) Profile saved the name only on blur / Done; Back could leave without saving.
- **Fix:** default singleton rows are placeholders stamped with the epoch and not queued
  (`insertPlaceholder`); any real server version replaces them, the first real edit gets a current
  time and syncs. After the first pull, the onboarding name fills the account when its name is
  empty (`adoptGuestName`; never replaces an existing name; not for "Keep separate"). Profile saves
  the name 0.6 s after typing stops, on blur / Done and when leaving the screen.

## D-048 — App lock: one fingerprint is enough (2026-11-29)

- **Bug (owner):** the automatic fingerprint prompt at start "did not work"; the user had to tap
  Unlock and authenticate again. The system log showed the first fingerprint succeeding.
- **Cause:** `PreferencesBridge` remounts the tree on a language change (`<Fragment key>`), which
  also happens at start-up when the stored language replaces the default. The lock screen was
  remounted while its prompt was open: the success went to the unmounted copy, and the new copy's
  prompt was refused (Android allows one at a time). Separately, the prompt's own pause / resume
  counted as leaving the app, so "re-lock immediately" locked again right after unlocking.
- **Fix:** lock state (unlocked sections, the open prompt, the re-lock clock, "already prompted")
  lives in `features/lock/lockSession.ts`, outside React and per account; a second unlock while a
  prompt is open joins it; `createRelockClock` ignores the prompt's own pause. The Unlock button is
  centred. Checked by the owner on the phone: one fingerprint opens the app.

## D-049 — Ask for background work by itself, once (2026-11-29)

- The owner asked for "allow background work" to switch on automatically. Android lets only the
  user grant it (system prompt); no app can exempt itself silently.
- So ÉTOILE opens the system prompt **by itself, once per device file**: after a reconciliation
  that planned at least one reminder, when battery optimisation applies, and not behind the app's
  own lock screen (it waits until the fingerprint unlock). "Deny" is respected: no second automatic
  prompt; the warning with **Allow background work** stays in Settings → Notifications, and setting
  a reminder shows a short hint with the same action (once per app run).
- `shouldAskBackgroundWork` (domain, tested), `askBackgroundWorkOnce` (services/battery.ts, flag
  `background_work_asked` in `app_meta`), called from `NotificationsBridge`.

## D-050 — Demo that stays open (2026-11-30)

- The owner wanted to see the app filled. Real accounts sync, so demo records stay in the separate
  demo file (development builds only). `EXPO_PUBLIC_START_IN_DEMO=ru|en` opens it filled on the first
  start; the choice is remembered (`src/db/demo/mode.ts`) until "Back to your data". Raising
  `SEED_VERSION` recreates the demo file only. Sync and notifications are off in the demo.
- `EXPO_PUBLIC_*` values are inlined in the bundle and Gradle does not track them: run
  `app:createBundleReleaseJsAndAssets --rerun` when the environment changes, and check that a
  production APK's bundle does not contain `dev-demo-load`.
