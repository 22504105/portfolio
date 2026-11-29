# Changelog

## 1.0.0 — unreleased

### Phase 8 — release preparation

- App icon: the cream four-point star on Rosewood, with an adaptive icon and a single-tone themed
  icon for Android 13+.
- Version 1.0.0; install and update guide, known limitations, manual QA checklist.

### Phase 7 — notifications, lock, search, polish

- Reminders for events, timed tasks, project and goal deadlines, habits, morning planning, evening
  reflection, the weekly review and budgets (80 % and 100 %), each with its own Android channel.
  Quiet hours, hidden notification text, default times; reminders follow every change and are
  checked again whenever the app opens. Exact to the minute.
- When battery saving is on for ÉTOILE, Settings → Notifications warns that reminders may be late
  and opens the system "Allow background work" prompt.
- App lock and separate journal and finance locks (fingerprint or PIN), re-lock after a chosen time
  in the background. Explained as access protection, not encryption.
- Global search across tasks, events, notes, journal, ideas, projects, goals, habits and
  transactions, with a type filter and highlighted matches; the journal and finance stay out of it
  while locked.
- Settings: appearance, Today sections (show, hide, reorder), language and region with a pinned
  time zone, planning defaults, notifications, privacy, about.
- Long transaction lists scroll smoothly; animations follow the system "remove animations" setting.

### Phase 6 — accounts and sync

- Create an account, confirm your email, sign in, reset or change the password, log out (keep or
  remove this phone's data) and delete the account with everything in it.
- Everything you created as a guest moves into your new account; when you sign into an existing
  account, ÉTOILE asks whether to merge or keep it separate.
- Cloud sync across devices: works offline, syncs when you come back, shows Synced / Syncing /
  Offline / Sync failed with Retry. When two devices edit the same thing, the newest edit wins and
  the other version is kept — notes and journal entries as a visible copy, the rest in Data → Sync
  conflicts, where you can restore it.
- Images attached to notes, journal entries and projects sync too.
- Accounts work once the Supabase project is set up (see docs/supabase.md); until then ÉTOILE stays
  a fully local app and says so.

### Phase 5 — finance

- Finance in Progress: income, expenses and net this month per currency, spending by category, a
  six-month chart, budgets, savings and recent transactions; amounts can be hidden.
- Add expenses and income with their own currency, category, date, description, payment method and
  an optional repeat (weekly, monthly, yearly); edit and delete with Undo.
- All transactions with search and filters; repeating ones can be stopped.
- Monthly budgets, overall or per category; savings goals with deposits and withdrawals that never
  count as spending, optionally linked to a goal.
- Today: "Month at a glance" with net this month, top spending and the monthly budget.
- Export transactions to CSV (opens correctly in Excel, including Cyrillic).
- Reviews now include income, expenses and net per currency.

### Phase 4 — goals, habits and reviews

- Progress tab: overview (active goals, this week's habits, recent achievements), goals, habits,
  reviews; finance stays marked for Phase 5.
- Goals: category, dates, motivation and progress by milestones, by a number with a unit or by a
  manual percentage; milestones, linked tasks, mark completed, reopen, archive, delete with Undo,
  and a list of completed and archived goals.
- Habits: a week grid to tick days, and a habit screen with current and longest streak, completion,
  this week and this month, a month heatmap you can tap to mark past days, history, pause and
  resume, archive and restore, edit and delete with Undo. Pausing never breaks a streak.
- Reviews for a day, a week or a month, built only from what you recorded, with arrows to earlier
  periods.
- Today: hold a habit to see its statistics; tap a deadline to open its goal or project.
- Fixed: Russian plural forms on the phone ("5 дней", not "5 дня").

### Phase 3 — Studio

- Studio with Overview, Projects, Notes, Journal and Ideas.
- Projects: cover colour and category, status, deadline (shown in the calendar), progress from tasks
  or milestones; a workspace with next tasks, a task list (drag to reorder) and a simple board,
  milestones, linked notes and images.
- Notes: Markdown with a formatting toolbar, a reading mode with tappable checklists, autosave with
  a visible status, pin, archive, duplicate, delete with Undo, tags, sorting, search, project link.
- Journal: entries with date, mood and tags, read in the diary type; search and filters; previews can
  be hidden.
- Ideas: quick capture with a type; turn an idea into a note, a task or a project in one tap.
- Images can be attached to notes, journal entries and projects (kept on the phone).
- Today: the quick note field now saves straight into your notes.

### Phase 2 — calendar and planner

- Calendar: month grid with markers and the selected day's agenda, a week timeline with all seven
  days, and the day view as the daily planner (all-day strip, time grid over your planner hours,
  untimed tasks, Inbox and evening reflection). Overlapping items sit side by side; overnight and
  multi-day events show on every day they cover; daylight-saving changes keep local times.
- Events: create, edit, duplicate, delete; all-day; location and notes; repeat daily / weekly on
  chosen days / monthly / yearly, every N, until a date or N times; edit or delete "this event",
  "this and following" or "all events".
- Tasks: details screen with subtasks (drag to reorder), status, reschedule to today / tomorrow /
  a date / the Inbox with Undo, duplicate, edit, delete with Undo; repeating tasks (the next one
  appears when you complete the current one).
- Inbox for tasks without a date, with drag reordering and quick planning.
- Evening reflection: mood in words, energy, four short prompts; saves itself; previous
  reflections by date.
- Today's schedule now includes events; links to the Inbox; upcoming deadlines.
- Profile, Data: export all data as JSON, save a backup on the phone, restore from a backup file
  (checked first; your current data is saved before it is replaced).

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
