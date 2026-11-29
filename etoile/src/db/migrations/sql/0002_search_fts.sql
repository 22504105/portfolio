-- Global search (SPEC §15): FTS5 indexes for note and journal text, kept in sync by triggers.
-- Local only (never synced). unicode61 with diacritics removed matches Cyrillic and Latin
-- case-insensitively; deleted rows are not indexed.
CREATE VIRTUAL TABLE `notes_fts` USING fts5(`note_id` UNINDEXED, `title`, `body`, tokenize = 'unicode61 remove_diacritics 2');
--> statement-breakpoint
CREATE TRIGGER `notes_fts_ai` AFTER INSERT ON `notes` BEGIN
  INSERT INTO `notes_fts` (`note_id`, `title`, `body`) SELECT new.`id`, new.`title`, new.`body_md` WHERE new.`deleted_at` IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER `notes_fts_au` AFTER UPDATE ON `notes` BEGIN
  DELETE FROM `notes_fts` WHERE `note_id` = old.`id`;
  INSERT INTO `notes_fts` (`note_id`, `title`, `body`) SELECT new.`id`, new.`title`, new.`body_md` WHERE new.`deleted_at` IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER `notes_fts_ad` AFTER DELETE ON `notes` BEGIN
  DELETE FROM `notes_fts` WHERE `note_id` = old.`id`;
END;
--> statement-breakpoint
INSERT INTO `notes_fts` (`note_id`, `title`, `body`) SELECT `id`, `title`, `body_md` FROM `notes` WHERE `deleted_at` IS NULL;
--> statement-breakpoint
CREATE VIRTUAL TABLE `journal_fts` USING fts5(`entry_id` UNINDEXED, `title`, `body`, tokenize = 'unicode61 remove_diacritics 2');
--> statement-breakpoint
CREATE TRIGGER `journal_fts_ai` AFTER INSERT ON `journal_entries` BEGIN
  INSERT INTO `journal_fts` (`entry_id`, `title`, `body`) SELECT new.`id`, new.`title`, new.`body_md` WHERE new.`deleted_at` IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER `journal_fts_au` AFTER UPDATE ON `journal_entries` BEGIN
  DELETE FROM `journal_fts` WHERE `entry_id` = old.`id`;
  INSERT INTO `journal_fts` (`entry_id`, `title`, `body`) SELECT new.`id`, new.`title`, new.`body_md` WHERE new.`deleted_at` IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER `journal_fts_ad` AFTER DELETE ON `journal_entries` BEGIN
  DELETE FROM `journal_fts` WHERE `entry_id` = old.`id`;
END;
--> statement-breakpoint
INSERT INTO `journal_fts` (`entry_id`, `title`, `body`) SELECT `id`, `title`, `body_md` FROM `journal_entries` WHERE `deleted_at` IS NULL;
