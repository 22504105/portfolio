# ÉTOILE

> The art of living beautifully.

A local-first personal planner for Android: tasks, calendar, creative projects, notes and journal,
goals and habits, and manual finance — in a calm editorial design. Built with Expo (React Native)
and TypeScript.

**Status:** version 1.0.0 (Phase 8). Everything in the specification for Android is in:
Today, calendar and planner, Studio (projects, notes, journal, ideas), goals, habits and reviews,
manual finance, accounts and cloud sync (Supabase, optional), local reminders, app / journal /
finance lock, global search, English and Russian. iPhone comes in Phase 9. See
[`CHANGELOG.md`](CHANGELOG.md) and the known limitations in
[`docs/deployment.md`](docs/deployment.md#9-known-limitations-100).

## Install on an Android phone

Download the APK, allow installing apps from that source, install (Play Protect warns about apps
from outside Google Play — expected). Updates install over the old version and keep the data. Then
allow notifications and, on Samsung / Xiaomi / Huawei, background work (Profile → Notifications).
Step by step: [`docs/deployment.md`](docs/deployment.md#5-installing-the-apk-on-the-phone).

## Stack

Expo SDK 58 · React Native 0.88 · Expo Router · TypeScript (strict) · Reanimated 4 ·
React Hook Form · Lucide icons · Cormorant Garamond + Manrope · Jest + React Native Testing
Library · SQLite (expo-sqlite) + Drizzle · Zod · i18next (en/ru) · Supabase (optional
accounts and sync) · expo-notifications · expo-local-authentication.

## Commands (PowerShell)

```powershell
cd etoile
npm install
npm run typecheck        # tsc --noEmit
npm run lint             # eslint .
npm run format:check     # prettier --check .
npm test                 # jest
npm run test:rls         # Supabase RLS test on embedded PostgreSQL
node scripts/build-icons.mjs  # app icon set from the approved design
npm run export:android   # bundle check (npx expo export -p android)
npm run db:generate      # after a schema change: SQL migration + bundle
npm run android          # build + install a debug build on an emulator/phone
```

## Documentation

- [`docs/setup.md`](docs/setup.md) — run it on an Android phone (development build, Wi-Fi / USB)
- [`docs/deployment.md`](docs/deployment.md) — EAS and local APK builds, signing key, installing, known limitations
- [`docs/testing.md`](docs/testing.md) — automated checks and the manual QA checklist
- [`docs/architecture.md`](docs/architecture.md) — layers, data flow, navigation
- [`docs/database.md`](docs/database.md) — local schema and conventions
- [`docs/design-system.md`](docs/design-system.md) — tokens, components, deviations from mock-ups
- [`docs/decisions.md`](docs/decisions.md) — decisions and library choices
- [`docs/ios-notes.md`](docs/ios-notes.md) — things to check in the iPhone phase
