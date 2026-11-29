# Testing

## 1. Automated checks (run before every merge)

From `E:\Projects\portfolio\etoile` (PowerShell):

```powershell
npx tsc --noEmit
npx eslint .
npm run format:check
npx jest                 # unit, repository (real SQLite), component, i18n, contrast tests
npm run test:rls         # Supabase RLS on embedded PostgreSQL: user A vs user B, every table + bucket
npm run test:rls:live    # the same checks through the public API of the real project (needs .env.local)
```

CI (`.github/workflows/etoile.yml`) runs typecheck, lint, Prettier, Jest and the embedded RLS test
on every pull request.

## 2. Manual QA checklist (release APK on a phone)

Use the `preview` APK (or a local release build), not the development build: startup, splash and
notifications behave differently in development. Mark each line ✅ / ❌ with a note.

Test data: create items named `QA …` and delete them at the end. If you are signed in, creating and
deleting them is synced too.

### Install and start

- [ ] Fresh install: the icon is the cream star on Rosewood (adaptive: also round / squircle masks;
      Android 13+ themed icon is a single-tone star).
- [ ] Splash: ÉTOILE ✦ on Vanilla Cream (dark theme: on Midnight), then onboarding.
- [ ] Update install over the previous APK keeps all data (same key, higher versionCode).
- [ ] Cold start to Today in about 2 s or less.

### Onboarding

- [ ] Language (English / Русский) switches the whole app at once.
- [ ] Name, interests, planner hours, first habit are saved; skipping works.
- [ ] After onboarding Today shows the greeting and empty states with working buttons.

### Modules — create, edit, complete, delete (with Undo)

- [ ] **Tasks:** Today / Tomorrow / date / Inbox, time, priority, repeat, subtasks, complete and
      Undo, move to another day.
- [ ] **Events:** timed and all-day, repeat; edit "this / following / all" occurrences; delete one
      occurrence.
- [ ] **Calendar:** month, week, day; tap an empty slot to create; drag in the day view.
- [ ] **Studio:** project with milestones and progress, board; notes (Markdown, checklist, tags,
      pin, archive, image); journal entry with mood; ideas → convert to task / note / project.
- [ ] **Progress:** goal with milestones; habits (yes/no, count, duration), streaks, rest days;
      weekly review.
- [ ] **Finance:** expense and income in two currencies, repeating transaction, budget (overall and
      per category), savings goal with deposit and withdrawal, CSV export opens in Excel with
      Cyrillic intact.
- [ ] **Evening reflection** and the reflections list.
- [ ] **Search:** finds a task, an event, a note by a word in its text (also Cyrillic), a journal
      entry, a transaction; type filter; "nothing found" text is visible above the keyboard.

### Offline

- [ ] Airplane mode: every module still works; sync status says Offline.
- [ ] Back online: status returns to Synced without data loss.

### Accounts and sync

- [ ] Sign up from guest: guest data moves into the account.
- [ ] Sign in on a second phone (or after reinstall): data arrives.
- [ ] Edit the same note on two phones offline, then sync: newest wins, the other version is kept.
- [ ] Log out keeping data / removing data; sign into another account: the other account's file
      opens, nothing mixes.
- [ ] Delete account: everything is gone on the server and on the phone.

### Backup and restore

- [ ] Settings → Data → Export JSON; restore it: the app saves a safety copy first and asks for
      confirmation; the data after restore matches.
- [ ] A broken or foreign JSON file is refused before anything changes.

### Notifications

- [ ] First reminder asks for permission (Android 13+); refusing shows "Open settings".
- [ ] With battery saving on, Settings → Notifications shows "Reminders may be late";
      **Allow background work** opens the system prompt; after Allow the warning disappears.
- [ ] Event reminder 10 minutes before arrives on time with the app closed (after allowing
      background work).
- [ ] Task with a time, habit reminder, morning planning, evening reflection, weekly review, budget
      at 80 % / 100 %.
- [ ] Quiet hours move a reminder to their end; "hide notification text" shows a generic text.
- [ ] Editing or deleting a record moves or cancels its reminder.
- [ ] Changing the language renames the notification channels in system settings.

### Lock

- [ ] App lock: fingerprint / PIN on start and after the re-lock time in the background.
- [ ] Journal lock and finance lock: sections and search results stay hidden until unlocked;
      search shows "Unlock to search …".
- [ ] Turning a lock on or off asks for authentication; the screens say it is not encryption.

### Appearance and accessibility

- [ ] Light, dark, system theme; Today sections hidden / reordered.
- [ ] Font size 1.3× (Settings → Display): no clipped buttons or overlapping text on Today, forms,
      search, quick create, settings.
- [ ] TalkBack: tabs, buttons, checkboxes and charts are announced with names.
- [ ] "Remove animations" on: sheets and toasts appear without motion.

## 3. Results of the Phase 7–8 check (2026-11-29)

Samsung Galaxy Note 10+ (Android 12, One UI), local release build, the owner's real data. Done by
the agent over adb with the owner's permission.

| Area                     | Result                                                                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Update over previous APK | ✅ data kept                                                                                                                                                      |
| Search                   | ✅ note by word prefix, event with date and time, open from result, deleted item disappears, empty state; Cyrillic input not possible over adb (covered by tests) |
| Notification channels    | ✅ all nine, names in Russian (after the fix)                                                                                                                     |
| Exact alarm              | ✅ set at the exact minute (`exactAllowReason=permission`)                                                                                                        |
| Reminder delivery        | ❌ with battery saving on (alarm deferred by Samsung's freezer, then lost) → ✅ on time with the app exempted (D-045)                                             |
| Battery warning          | ✅ shown, opens the system prompt; disappearing after Allow not checked (needs the owner's tap)                                                                   |
| Font scale 1.3×          | ✅ Today, search, quick create                                                                                                                                    |
| Cold start               | ✅ first frame 0.88–0.90 s, Today in about 1–2 s                                                                                                                  |
| Locks                    | not checked (needs the owner's fingerprint)                                                                                                                       |
