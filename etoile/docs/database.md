# Local database

SQLite via `expo-sqlite` + Drizzle ORM. Implemented in Phase 1b (`src/db`). The remote Postgres mirror (Phase 6) uses the same tables plus RLS.

## Files

| File                 | When                                      |
| -------------------- | ----------------------------------------- |
| `etoile-guest.db`    | no account (default)                      |
| `etoile-<userId>.db` | signed-in user (Phase 6)                  |
| `etoile-demo.db`     | development builds only, "Load demo data" |

The client opens exactly one file at a time; switching closes the current connection and remounts
live queries.

## Conventions

- **Common columns** on every synced table: `id` (UUID text, generated on the device with
  `expo-crypto`), `user_id` (text; `'guest'` until an account exists), `created_at`, `updated_at`
  (UTC ISO strings), `deleted_at` (nullable — soft delete / tombstone), `version` (integer, +1 on
  every local edit).
- Reads exclude `deleted_at IS NOT NULL` by default.
- **Points in time** — UTC ISO strings. **Date-only values** — `YYYY-MM-DD` text, no time zone.
  Events store an IANA `timezone`; recurrence expands on wall-clock time in that zone (D-030).
- **All-day events** — `start_at` / `end_at` are UTC midnights (`YYYY-MM-DDT00:00:00.000Z`), end
  exclusive, expanded in UTC: plain dates in every time zone (D-031).
- **Recurrence** — an RRULE subset (`FREQ`, `INTERVAL`, `BYDAY`, `BYMONTHDAY`, `COUNT` / `UNTIL` as a
  local date); `event_exceptions` holds cancelled or modified occurrences keyed by the original start
  (normalised UTC ISO). A recurring task is a series: one row per pending occurrence, same
  `series_id`, `COUNT` counts the remaining occurrences.
- **Money** — `amount_minor` integer (minor units) + ISO 4217 `currency`. Never floats.
- **JSON** columns (dashboard layout, interests, default reminders) are text validated by Zod.
- Booleans are integers 0/1 (Drizzle `mode: 'boolean'`).

## Tables (synced)

| Table                    | Key fields                                                                                                                                                                                     | Notes                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `profiles`               | display_name, avatar_attachment_id                                                                                                                                                             | 1 row per user                                           |
| `user_preferences`       | language, currency, date/time format, week_start, timezone mode, planner hours, defaults, theme, dashboard_layout, privacy flags, lock settings, quiet hours, interests                        | 1 row per user                                           |
| `notification_settings`  | category, enabled, time                                                                                                                                                                        | unique (user, category)                                  |
| `categories`             | scope, name, color, icon, is_default, sort_order                                                                                                                                               | unique (user, scope, name)                               |
| `tags`                   | name                                                                                                                                                                                           | unique (user, name)                                      |
| `tasks`                  | title, description, status, priority, date (null = inbox), start_at, end_at, duration_minutes, project_id, goal_id, goal_milestone_id, category_id, series_id, rrule, sort_order, completed_at | recurring task = series; only the next occurrence exists |
| `task_subtasks`          | task_id, title, completed_at, sort_order                                                                                                                                                       |                                                          |
| `events`                 | title, description, location, all_day, start_at, end_at, timezone, category_id, color, rrule                                                                                                   | occurrences expanded at query time                       |
| `event_exceptions`       | event_id, original_start_at, is_cancelled, overrides                                                                                                                                           | unique (event_id, original_start_at)                     |
| `reminders`              | entity_type, entity_id, offset_minutes / remind_at                                                                                                                                             | polymorphic, validated in repositories                   |
| `projects`               | name, description, category_id, color, cover_attachment_id, dates, priority, status, progress_method, sort_order                                                                               |                                                          |
| `project_milestones`     | project_id, title, due_date, completed_at, sort_order                                                                                                                                          |                                                          |
| `notes`                  | title, body_md, project_id, category_id, pinned, archived_at                                                                                                                                   |                                                          |
| `note_tags`              | note_id, tag_id                                                                                                                                                                                | PK (note_id, tag_id)                                     |
| `journal_entries`        | title, entry_date, mood, body_md                                                                                                                                                               |                                                          |
| `journal_entry_tags`     | journal_entry_id, tag_id                                                                                                                                                                       |                                                          |
| `ideas`                  | title, body, idea_type, converted_to_type, converted_to_id, archived_at                                                                                                                        | conversion creates + links + archives                    |
| `daily_reflections`      | date, mood, energy, achievements, challenges, gratitude, notes                                                                                                                                 | unique (user, date)                                      |
| `goals`                  | name, description, category, dates, motivation, progress_method, manual_percent, current/target value, unit, status, savings_goal_id                                                           |                                                          |
| `goal_milestones`        | goal_id, title, completed_at, sort_order                                                                                                                                                       |                                                          |
| `habits`                 | name, icon, color, category_id, tracking_type, target_quantity, unit, frequency_type, weekdays (bitmask), times_per_week, reminder_time, start_date, archived_at                               |                                                          |
| `habit_pauses`           | habit_id, start_date, end_date                                                                                                                                                                 |                                                          |
| `habit_logs`             | habit_id, log_date, quantity                                                                                                                                                                   | unique (habit_id, log_date)                              |
| `transactions`           | kind, amount_minor, currency, occurred_on, category_id, description, payment_method, recurring_id, occurrence_date                                                                             | unique (recurring_id, occurrence_date)                   |
| `recurring_transactions` | template fields, rrule, start_date, active                                                                                                                                                     |                                                          |
| `budgets`                | category_id (null = overall), amount_minor, currency, start_month, active                                                                                                                      | one currency                                             |
| `savings_goals`          | name, target_minor, currency, deadline, goal_id                                                                                                                                                | one currency                                             |
| `savings_entries`        | savings_goal_id, kind, amount_minor, occurred_on, note                                                                                                                                         | not income/expense                                       |
| `attachments`            | entity_type, entity_id, storage_path, local_uri, mime_type, size_bytes, width, height                                                                                                          | polymorphic                                              |

## Local-only tables

`sync_outbox` (ordered mutations), `sync_state` (per-table `last_pulled_at`), `sync_conflicts`,
`scheduled_notifications` (record → notification ids), `app_meta` (schema version, flags),
`notes_fts` and `journal_fts` (FTS5, migration 0002, raw SQL outside the Drizzle schema): title +
body of live rows, kept current by insert / update / delete triggers on `notes` and
`journal_entries` (a soft delete removes the row from the index, a restore puts it back). Not
synced and not in backups — they are derived from the rows. See D-043.

## Indexes

At least `(user_id, date)`, `(user_id, project_id)`, `(user_id, occurred_on)`,
`(habit_id, log_date)`, `(user_id, updated_at)`, `(user_id, deleted_at)`.

## Migrations

Drizzle-generated SQL in `src/db/migrations`, applied on app start inside a transaction. A
migration never drops user data without an explicit data-preserving step. The backup file
(Phase 2) records the schema version so restore can validate it.

## Code map

| Path                            | What                                                           |
| ------------------------------- | -------------------------------------------------------------- |
| `src/db/schema/*`               | Drizzle tables (common columns in `common.ts`)                 |
| `src/db/migrations/sql`         | drizzle-kit SQL + journal (generated)                          |
| `src/db/migrations/bundle.ts`   | the same SQL as a TS module for Metro (generated)              |
| `src/db/migrate.ts`             | runs pending migrations in one transaction                     |
| `src/db/client.ts`              | opens the owner's file, WAL + foreign keys, migrates           |
| `src/db/DatabaseProvider.tsx`   | current file + repositories; switching owner remounts the tree |
| `src/db/repositories/*`         | the only write path: Zod → row + outbox in one transaction     |
| `src/db/hooks.ts`               | live queries (`usePreferences`)                                |
| `src/db/live.ts`                | live single-table reads for screens (tasks, habits, …)         |
| `src/db/useRepoQuery.ts`        | live multi-table reads through repositories (calendar, D-032)  |
| `src/services/backup.ts`        | JSON backup: export, validation, transactional restore (D-033) |
| `src/db/repositories/studio.ts` | projects, milestones, notes, journal, tags, ideas, attachments |

### Migration history

| #    | File                              | Change                                                                  |
| ---- | --------------------------------- | ----------------------------------------------------------------------- |
| 0000 | `0000_init.sql`                   | All tables (Phase 1b)                                                   |
| 0001 | `0001_aspiring_james_howlett.sql` | `goals.completed_at` (Phase 4, additive; old backups restore with null) |

## Repository contract

Every write goes through `insertSynced` / `updateSynced` / `softDeleteSynced` / `restoreSynced`
(`repositories/base.ts`): input parsed by Zod, `version` + 1 and `updated_at` on every edit, and a
`sync_outbox` row (`upsert` or `delete`, full row as JSON) written in the same SQLite transaction.
Reads filter by `user_id` and `deleted_at IS NULL`. Guest rows use `user_id = 'guest'` (rewritten on
sign-up, spec §5.3). Unique keys that soft-deleted rows still hold (category name, habit log day) are
handled by restoring the tombstone instead of inserting a duplicate.

## Changing the schema

1. Edit `src/db/schema/*`.
2. `npm run db:generate` (SQL + bundle). Never edit generated SQL by hand; never drop user data
   without a data-preserving step.
3. Repository tests run the new migration on a real SQLite database (`tests/db`).

## Remote mirror (Phase 6)

Supabase Postgres mirrors every synced table (generated from this schema, `npm run
supabase:schema` → `supabase/migrations/`), plus `server_updated_at` (pull cursor, set by a
trigger that also enforces last-write-wins), RLS on every table and the private `attachments`
bucket. Differences from the local file and why: D-041. Rows with a natural key have deterministic
ids (UUID v5 of the key) so the same row created on two devices merges. Local-only:
`sync_outbox`, `sync_state`, `sync_conflicts`, `app_meta` (guest import / decision flags).
