CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`scope` text NOT NULL,
	`name` text NOT NULL,
	`color` text,
	`icon` text,
	`is_default` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_user_scope_name_uq` ON `categories` (`user_id`,`scope`,`name`);--> statement-breakpoint
CREATE INDEX `categories_user_updated_idx` ON `categories` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `notification_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`category` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`time` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notification_settings_user_category_uq` ON `notification_settings` (`user_id`,`category`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`display_name` text DEFAULT '' NOT NULL,
	`avatar_attachment_id` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_user_uq` ON `profiles` (`user_id`);--> statement-breakpoint
CREATE TABLE `tags` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tags_user_name_uq` ON `tags` (`user_id`,`name`);--> statement-breakpoint
CREATE TABLE `user_preferences` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`language` text,
	`currency` text DEFAULT 'EUR' NOT NULL,
	`date_format` text DEFAULT 'locale' NOT NULL,
	`time_format` text DEFAULT '24h' NOT NULL,
	`week_start` integer DEFAULT 1 NOT NULL,
	`timezone_mode` text DEFAULT 'device' NOT NULL,
	`fixed_timezone` text,
	`planner_start` text DEFAULT '06:00' NOT NULL,
	`planner_end` text DEFAULT '23:00' NOT NULL,
	`default_event_minutes` integer DEFAULT 60 NOT NULL,
	`default_task_priority` text DEFAULT 'medium' NOT NULL,
	`default_reminders` text DEFAULT '[]' NOT NULL,
	`theme` text DEFAULT 'system' NOT NULL,
	`dashboard_layout` text DEFAULT '[]' NOT NULL,
	`hide_amounts` integer DEFAULT false NOT NULL,
	`hide_journal_previews` integer DEFAULT false NOT NULL,
	`app_lock` integer DEFAULT false NOT NULL,
	`journal_lock` integer DEFAULT false NOT NULL,
	`finance_lock` integer DEFAULT false NOT NULL,
	`lock_timeout` integer DEFAULT 60 NOT NULL,
	`quiet_hours_start` text,
	`quiet_hours_end` text,
	`notification_privacy` integer DEFAULT true NOT NULL,
	`interests` text DEFAULT '[]' NOT NULL,
	`onboarded_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_preferences_user_uq` ON `user_preferences` (`user_id`);--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`category_id` text,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`start_month` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `budgets_user_idx` ON `budgets` (`user_id`,`active`);--> statement-breakpoint
CREATE TABLE `recurring_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`kind` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`category_id` text,
	`description` text,
	`payment_method` text,
	`rrule` text NOT NULL,
	`start_date` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `recurring_transactions_user_idx` ON `recurring_transactions` (`user_id`,`active`);--> statement-breakpoint
CREATE TABLE `savings_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`savings_goal_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`occurred_on` text NOT NULL,
	`note` text,
	FOREIGN KEY (`savings_goal_id`) REFERENCES `savings_goals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `savings_entries_goal_idx` ON `savings_entries` (`savings_goal_id`);--> statement-breakpoint
CREATE TABLE `savings_goals` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`target_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`deadline` text,
	`goal_id` text
);
--> statement-breakpoint
CREATE INDEX `savings_goals_user_idx` ON `savings_goals` (`user_id`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`kind` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`occurred_on` text NOT NULL,
	`category_id` text,
	`description` text,
	`payment_method` text,
	`recurring_id` text,
	`occurrence_date` text,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recurring_id`) REFERENCES `recurring_transactions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `transactions_user_occurred_idx` ON `transactions` (`user_id`,`occurred_on`);--> statement-breakpoint
CREATE INDEX `transactions_user_updated_idx` ON `transactions` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_recurring_occurrence_uq` ON `transactions` (`recurring_id`,`occurrence_date`);--> statement-breakpoint
CREATE TABLE `app_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scheduled_notifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`notification_id` text NOT NULL,
	`fire_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scheduled_notifications_notification_uq` ON `scheduled_notifications` (`notification_id`);--> statement-breakpoint
CREATE TABLE `sync_conflicts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`table_name` text NOT NULL,
	`row_id` text NOT NULL,
	`payload` text NOT NULL,
	`detected_at` text NOT NULL,
	`resolved_at` text
);
--> statement-breakpoint
CREATE TABLE `sync_outbox` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`table_name` text NOT NULL,
	`row_id` text NOT NULL,
	`op` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text
);
--> statement-breakpoint
CREATE TABLE `sync_state` (
	`table_name` text PRIMARY KEY NOT NULL,
	`last_pulled_at` text
);
--> statement-breakpoint
CREATE TABLE `daily_reflections` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`date` text NOT NULL,
	`mood` integer,
	`energy` integer,
	`achievements` text,
	`challenges` text,
	`gratitude` text,
	`notes` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_reflections_user_date_uq` ON `daily_reflections` (`user_id`,`date`);--> statement-breakpoint
CREATE TABLE `event_exceptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`event_id` text NOT NULL,
	`original_start_at` text NOT NULL,
	`is_cancelled` integer DEFAULT false NOT NULL,
	`title` text,
	`start_at` text,
	`end_at` text,
	`location` text,
	`description` text,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_exceptions_event_original_uq` ON `event_exceptions` (`event_id`,`original_start_at`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`location` text,
	`all_day` integer DEFAULT false NOT NULL,
	`start_at` text NOT NULL,
	`end_at` text NOT NULL,
	`timezone` text NOT NULL,
	`category_id` text,
	`color` text,
	`rrule` text,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `events_user_start_idx` ON `events` (`user_id`,`start_at`);--> statement-breakpoint
CREATE INDEX `events_user_updated_idx` ON `events` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `events_user_deleted_idx` ON `events` (`user_id`,`deleted_at`);--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`offset_minutes` integer,
	`remind_at` text
);
--> statement-breakpoint
CREATE INDEX `reminders_entity_idx` ON `reminders` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `task_subtasks` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`task_id` text NOT NULL,
	`title` text NOT NULL,
	`completed_at` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `task_subtasks_task_idx` ON `task_subtasks` (`task_id`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'todo' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`date` text,
	`start_at` text,
	`end_at` text,
	`duration_minutes` integer,
	`project_id` text,
	`goal_id` text,
	`goal_milestone_id` text,
	`category_id` text,
	`series_id` text,
	`rrule` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`completed_at` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`goal_milestone_id`) REFERENCES `goal_milestones`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tasks_user_date_idx` ON `tasks` (`user_id`,`date`);--> statement-breakpoint
CREATE INDEX `tasks_user_project_idx` ON `tasks` (`user_id`,`project_id`);--> statement-breakpoint
CREATE INDEX `tasks_user_updated_idx` ON `tasks` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `tasks_user_deleted_idx` ON `tasks` (`user_id`,`deleted_at`);--> statement-breakpoint
CREATE TABLE `goal_milestones` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`goal_id` text NOT NULL,
	`title` text NOT NULL,
	`completed_at` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `goal_milestones_goal_idx` ON `goal_milestones` (`goal_id`);--> statement-breakpoint
CREATE TABLE `goals` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category` text DEFAULT 'personal' NOT NULL,
	`start_date` text,
	`target_date` text,
	`motivation` text,
	`progress_method` text DEFAULT 'manual' NOT NULL,
	`manual_percent` integer,
	`current_value` real,
	`target_value` real,
	`unit` text,
	`status` text DEFAULT 'active' NOT NULL,
	`savings_goal_id` text,
	FOREIGN KEY (`savings_goal_id`) REFERENCES `savings_goals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `goals_user_target_idx` ON `goals` (`user_id`,`target_date`);--> statement-breakpoint
CREATE INDEX `goals_user_updated_idx` ON `goals` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `habit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`habit_id` text NOT NULL,
	`log_date` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `habit_logs_habit_date_uq` ON `habit_logs` (`habit_id`,`log_date`);--> statement-breakpoint
CREATE INDEX `habit_logs_user_updated_idx` ON `habit_logs` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `habit_pauses` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`habit_id` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `habit_pauses_habit_idx` ON `habit_pauses` (`habit_id`);--> statement-breakpoint
CREATE TABLE `habits` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`icon` text,
	`color` text,
	`category_id` text,
	`tracking_type` text DEFAULT 'done' NOT NULL,
	`target_quantity` integer,
	`unit` text,
	`frequency_type` text DEFAULT 'daily' NOT NULL,
	`weekdays` integer,
	`times_per_week` integer,
	`reminder_time` text,
	`start_date` text NOT NULL,
	`archived_at` text,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `habits_user_updated_idx` ON `habits` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`storage_path` text,
	`local_uri` text,
	`mime_type` text NOT NULL,
	`size_bytes` integer,
	`width` integer,
	`height` integer
);
--> statement-breakpoint
CREATE INDEX `attachments_entity_idx` ON `attachments` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `ideas` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`title` text NOT NULL,
	`body` text,
	`idea_type` text,
	`converted_to_type` text,
	`converted_to_id` text,
	`archived_at` text
);
--> statement-breakpoint
CREATE INDEX `ideas_user_updated_idx` ON `ideas` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `journal_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`entry_date` text NOT NULL,
	`mood` integer,
	`body_md` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `journal_entries_user_date_idx` ON `journal_entries` (`user_id`,`entry_date`);--> statement-breakpoint
CREATE TABLE `journal_entry_tags` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`journal_entry_id` text NOT NULL,
	`tag_id` text NOT NULL,
	FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journal_entry_tags_entry_tag_uq` ON `journal_entry_tags` (`journal_entry_id`,`tag_id`);--> statement-breakpoint
CREATE TABLE `note_tags` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`note_id` text NOT NULL,
	`tag_id` text NOT NULL,
	FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `note_tags_note_tag_uq` ON `note_tags` (`note_id`,`tag_id`);--> statement-breakpoint
CREATE TABLE `notes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`body_md` text DEFAULT '' NOT NULL,
	`project_id` text,
	`category_id` text,
	`pinned` integer DEFAULT false NOT NULL,
	`archived_at` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `notes_user_project_idx` ON `notes` (`user_id`,`project_id`);--> statement-breakpoint
CREATE INDEX `notes_user_updated_idx` ON `notes` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `project_milestones` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	`due_date` text,
	`completed_at` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `project_milestones_project_idx` ON `project_milestones` (`project_id`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category_id` text,
	`color` text,
	`cover_attachment_id` text,
	`start_date` text,
	`deadline` text,
	`priority` text DEFAULT 'medium' NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`progress_method` text DEFAULT 'tasks' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `projects_user_deadline_idx` ON `projects` (`user_id`,`deadline`);--> statement-breakpoint
CREATE INDEX `projects_user_updated_idx` ON `projects` (`user_id`,`updated_at`);