import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { day, flag, syncColumns } from './common';
import { categories, tags } from './core';

export const PROJECT_STATUSES = [
  'planned',
  'in_progress',
  'on_hold',
  'completed',
  'archived',
] as const;

export const projects = sqliteTable(
  'projects',
  {
    ...syncColumns,
    name: text('name').notNull(),
    description: text('description'),
    categoryId: text('category_id').references(() => categories.id),
    color: text('color'),
    coverAttachmentId: text('cover_attachment_id'),
    startDate: day('start_date'),
    deadline: day('deadline'),
    priority: text('priority').notNull().default('medium'),
    status: text('status', { enum: PROJECT_STATUSES }).notNull().default('planned'),
    progressMethod: text('progress_method', { enum: ['tasks', 'milestones'] })
      .notNull()
      .default('tasks'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    index('projects_user_deadline_idx').on(t.userId, t.deadline),
    index('projects_user_updated_idx').on(t.userId, t.updatedAt),
  ],
);

export const projectMilestones = sqliteTable(
  'project_milestones',
  {
    ...syncColumns,
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id),
    title: text('title').notNull(),
    dueDate: day('due_date'),
    completedAt: text('completed_at'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('project_milestones_project_idx').on(t.projectId)],
);

export const notes = sqliteTable(
  'notes',
  {
    ...syncColumns,
    title: text('title').notNull().default(''),
    bodyMd: text('body_md').notNull().default(''),
    projectId: text('project_id').references(() => projects.id),
    categoryId: text('category_id').references(() => categories.id),
    pinned: flag('pinned').notNull().default(false),
    archivedAt: text('archived_at'),
  },
  (t) => [
    index('notes_user_project_idx').on(t.userId, t.projectId),
    index('notes_user_updated_idx').on(t.userId, t.updatedAt),
  ],
);

/**
 * Join tables carry the common columns too, so tag removals sync as tombstones
 * (docs/database.md: improvement over a bare composite primary key).
 */
export const noteTags = sqliteTable(
  'note_tags',
  {
    ...syncColumns,
    noteId: text('note_id')
      .notNull()
      .references(() => notes.id),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id),
  },
  (t) => [uniqueIndex('note_tags_note_tag_uq').on(t.noteId, t.tagId)],
);

export const journalEntries = sqliteTable(
  'journal_entries',
  {
    ...syncColumns,
    title: text('title').notNull().default(''),
    entryDate: day('entry_date').notNull(),
    mood: integer('mood'),
    bodyMd: text('body_md').notNull().default(''),
  },
  (t) => [index('journal_entries_user_date_idx').on(t.userId, t.entryDate)],
);

export const journalEntryTags = sqliteTable(
  'journal_entry_tags',
  {
    ...syncColumns,
    journalEntryId: text('journal_entry_id')
      .notNull()
      .references(() => journalEntries.id),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id),
  },
  (t) => [uniqueIndex('journal_entry_tags_entry_tag_uq').on(t.journalEntryId, t.tagId)],
);

export const ideas = sqliteTable(
  'ideas',
  {
    ...syncColumns,
    title: text('title').notNull(),
    body: text('body'),
    ideaType: text('idea_type'),
    convertedToType: text('converted_to_type'),
    convertedToId: text('converted_to_id'),
    archivedAt: text('archived_at'),
  },
  (t) => [index('ideas_user_updated_idx').on(t.userId, t.updatedAt)],
);

/** Polymorphic (entity_type, entity_id), validated in repositories. */
export const attachments = sqliteTable(
  'attachments',
  {
    ...syncColumns,
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    storagePath: text('storage_path'),
    localUri: text('local_uri'),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes'),
    width: integer('width'),
    height: integer('height'),
  },
  (t) => [index('attachments_entity_idx').on(t.entityType, t.entityId)],
);
