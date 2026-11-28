# Changelog

## 0.1.0 — unreleased

### Phase 1c — onboarding, Today, first forms

- Onboarding: welcome, name and language, interests (create matching categories), planning rhythm
  (first day of week, clock, planner hours, currency), summary. First launch opens it; afterwards
  the app starts on Today.
- Today on real local data: French eyebrow and a greeting with your name, daily completion ring,
  schedule of timed tasks, tasks with one-tap complete and Undo, habits with one-tap complete or a
  quantity stepper, calm empty states for a new page, honest "Coming in Phase N" for later sections.
- Quick-create Task and Habit forms work; the other items still say "In development". No reminder
  options are shown until notifications work.
- Development builds: "Load demo data" opens a separate demo database (never in the preview APK).
- Setup and deployment guides for Windows: development build, EAS preview APK, local Gradle
  fallback, signing-key backup, installing and updating on the phone.

### Phase 1b — data layer

- Local SQLite database (expo-sqlite + Drizzle) with every table of the data model, generated
  migrations applied on start in one transaction, one database file per user (guest for now).
- Repositories for profile, preferences, categories, tasks, habits and habit logs: validation,
  versioning, soft delete with undo, and a sync outbox entry written with every change.
- Habit and Today rules as tested pure functions: scheduled days, streaks for every frequency,
  completion rate, daily completion.
- English and Russian (correct Russian plurals); theme and language are saved on the device.

### Phase 1a — project shell

- Expo SDK 58 project with TypeScript strict, Expo Router, ESLint, Prettier, Jest and CI.
- Palette B theme (light and dark), Cormorant Garamond + Manrope, contrast test for both themes.
- Design-system components: buttons, fields, pickers, checkbox, switch, progress ring and bar,
  chips, segmented control, entity markers, bottom sheet, dialogs, toast with Undo, skeleton,
  empty / error states, sync status badge, FAB.
- Navigation: Today, Calendar, Studio, Progress tabs with a centred "+" that opens the
  quick-create sheet; profile and search from the header; honest "In development" pages.
- App identity (`app.config.ts`) and EAS profiles for development and preview APKs.
