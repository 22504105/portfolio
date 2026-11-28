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
