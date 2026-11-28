# Architecture

ÉTOILE is a local-first React Native (Expo) app. Release target: Android APK (sideloaded); code
stays cross-platform for a later iPhone phase.

## Layers

```text
src/app/            Expo Router routes (thin: re-export a screen)
src/features/*      screens, hooks and components per module
src/components/ui   design-system components (theme tokens only)
src/components/layout  app chrome: header, tab bar, quick-create sheet, placeholders
src/domain/         pure business logic, 100 % unit-tested (no React, no I/O)
src/db/             Drizzle schema, migrations, repositories, per-user DB client
src/sync/           outbox push / pull / conflicts                                  (Phase 6)
src/services/       notifications, security, export, backup, supabase              (later)
src/stores/         Zustand — UI state only, never persisted records
src/theme/          colour tokens (light/dark), typography, spacing, useTheme/makeStyles
src/i18n/           dictionaries + t()
```

Rules that shape the code:

- **Every read and write goes through repositories into SQLite.** Screens never talk to the
  database or the network directly. Reactive reads use Drizzle `useLiveQuery`.
- **One source of truth per entity.** Other screens query the same row (a project task is a
  `tasks` row; a deadline appears in the calendar by query).
- **Business rules are pure functions** in `src/domain` (progress, streaks, money, recurrence).
- **Theme tokens only** in screens and components. ESLint rejects hex colour literals outside
  `src/theme`.
- **Strings only through `t()`.**

## Data flow

```text
Screen ──▶ hook (features/*) ──▶ repository (db/repositories) ──▶ SQLite (per-user file)
   ▲                                    │  same transaction
   └──── useLiveQuery ◀─────────────────┴──▶ sync_outbox ──▶ (Phase 6) Supabase
```

- Guest database `etoile-guest.db`; signed-in user `etoile-<userId>.db`; dev demo `etoile-demo.db`.
  Switching account closes one file and opens another, so data cannot mix.
- Each mutation writes the row and a `sync_outbox` entry in one SQLite transaction (from Phase 1b),
  so Phase 6 adds push/pull without touching repositories.
- Screens read through live hooks (`src/db/live.ts`, `usePreferences`) and write only through
  repositories or small action modules (`src/features/today/actions.ts`), so a change appears on
  every screen that shows the row.
- Conflicts: last-write-wins by `updated_at`; the losing version is kept in `sync_conflicts`
  (notes and journal get a visible conflict copy).

## Navigation

```text
Root Stack (src/app/_layout.tsx)
├── (tabs)  Tabs from expo-router/js-tabs, custom TabBar
│   ├── index      Today
│   ├── calendar   Calendar
│   ├── [+]        quick-create sheet (not a route)
│   ├── studio     Studio (segmented: projects / notes / journal / ideas)
│   └── progress   Progress (segmented: goals / habits / finance / reviews)
├── onboarding     first launch only: (tabs) redirects here while onboarded_at is empty
├── profile        opened from the header avatar (not a tab)
├── search         opened from the header search icon
└── create/[kind]  quick-create forms (modal presentation): task and habit work (Phase 1c),
                   the rest show "In development"; `?date=today|inbox`, `?name=` prefill
```

Root providers, outside in: GestureHandlerRootView → SafeAreaProvider → ThemeProvider →
DatabaseProvider (opens the owner's file, runs migrations) → PreferencesBridge (applies stored theme
and language, then hides the native splash) → navigation ThemeProvider → ToastProvider → Stack (+ the quick-create sheet, an own `Modal`-based
bottom sheet — `docs/decisions.md` D-012). The native splash stays
until the fonts are loaded and the stored preferences are applied.

Deep links use the `etoile://` scheme (Expo Router maps routes automatically; detail routes such as
`etoile://task/<id>` arrive with their screens).

## Theme

`src/theme/colors.ts` holds Palette B for light and dark. `ThemeProvider` resolves the preference
(system / light / dark) to one of two prebuilt theme objects; `makeStyles(factory)` caches one
`StyleSheet` per theme. `tests/unit/contrast.test.ts` checks every allowed text/background pair and
every quick-create badge in both themes.

## Builds

- Development build (dev client) for day-to-day work; preview APK for real use (EAS, `eas.json`).
- Local Gradle fallback documented in `docs/deployment.md` (Phase 1c).
- `android.package` and the signing key are permanent once the first APK is installed.

## Testing

Jest (`jest-expo`) + React Native Testing Library. Domain functions and the contrast table are
unit-tested; components are tested for behaviour and accessibility (roles, names, states). CI runs
typecheck, lint, format check and tests on every push and PR that touches `etoile/`.
