# ÉTOILE

> The art of living beautifully.

A local-first personal planner for Android: tasks, calendar, creative projects, notes and journal,
goals and habits, and manual finance — in a calm editorial design. Built with Expo (React Native)
and TypeScript.

**Status:** Phase 6 — accounts and cloud sync (Supabase; see `docs/supabase.md`) on top of manual
finance (Phase 5), goals, habits and reviews (Phase 4), the Studio (Phase 3), the calendar and planner (Phase 2),
onboarding and Today (1c), the local data layer (1b) and the app shell (1a). Product features
arrive phase by phase; see [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) and
[`docs/requirements.md`](docs/requirements.md).

## Stack

Expo SDK 58 · React Native 0.88 · Expo Router · TypeScript (strict) · Reanimated 4 ·
React Hook Form · Lucide icons · Cormorant Garamond + Manrope · Jest + React Native Testing
Library · SQLite (expo-sqlite) + Drizzle · Zod · i18next (en/ru). Planned: Supabase (optional
sync).

## Commands (PowerShell)

```powershell
cd etoile
npm install
npm run typecheck        # tsc --noEmit
npm run lint             # eslint .
npm run format:check     # prettier --check .
npm test                 # jest
npm run export:android   # bundle check (npx expo export -p android)
npm run db:generate      # after a schema change: SQL migration + bundle
npm run android          # build + install a debug build on an emulator/phone
```

## Documentation

- [`docs/setup.md`](docs/setup.md) — run it on an Android phone (development build, Wi-Fi / USB)
- [`docs/deployment.md`](docs/deployment.md) — EAS and local APK builds, signing key, installing
- [`docs/architecture.md`](docs/architecture.md) — layers, data flow, navigation
- [`docs/database.md`](docs/database.md) — local schema and conventions
- [`docs/design-system.md`](docs/design-system.md) — tokens, components, deviations from mock-ups
- [`docs/decisions.md`](docs/decisions.md) — decisions and library choices
- [`docs/ios-notes.md`](docs/ios-notes.md) — things to check in the iPhone phase
