# ÉTOILE — requirements (summary)

ÉTOILE is a personal life-management app for Android (iPhone later): daily planning and tasks, a
calendar, creative projects, notes and a private journal, goals and habits, and manual personal
finance — in one calm, editorial interface.

## Product principles

- **Local-first.** Everything works offline and without an account; data lives in SQLite on the
  device. Optional accounts and sync come later.
- **Honest interface.** No fake data, no dead buttons; unfinished areas are labelled
  "In development".
- **One source of truth.** A record exists once and is shown wherever it is relevant.
- **Correct money.** Integer minor units with a currency code; totals grouped by currency.
- **Privacy.** No secrets in the app bundle; personal content is never logged; optional app,
  journal and finance lock.
- **Two languages.** English and Russian, with correct Russian plural forms.
- **Accessible.** WCAG contrast for text and icons, screen-reader labels, large font support,
  48 dp touch targets, reduced motion.

## Modules

| Module   | Highlights                                                                                    |
| -------- | --------------------------------------------------------------------------------------------- |
| Today    | greeting, daily completion, schedule, tasks, habits, deadlines, quick note, month at a glance |
| Calendar | month / week / day; the day view is the daily planner; recurring events with exceptions       |
| Tasks    | inbox, subtasks, priorities, recurrence, drag reorder, quick reschedule, Undo                 |
| Studio   | projects with milestones and a board, Markdown notes with autosave, journal, ideas            |
| Progress | goals (manual / numeric / milestones), habits with streaks and heatmap, reviews               |
| Finance  | income and expenses, recurring transactions, budgets, savings goals, CSV export               |
| Settings | appearance, language and region, planning, notifications, privacy, data backup/restore        |

## Platform

- Android APK distributed directly (no store for now); the signing key and package name are
  permanent so updates keep local data.
- Expo (React Native) with TypeScript, Expo Router, SQLite + Drizzle, Reanimated.
- Delivered in phases, each reviewed before the next starts (see `IMPLEMENTATION_PLAN.md`).
