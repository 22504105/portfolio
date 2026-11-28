import { and, asc, desc, eq, inArray, isNotNull, isNull, like, or } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

import { derivedTitle } from '@/domain/markdown';
import {
  attachmentInputSchema,
  ideaInputSchema,
  ideaPatchSchema,
  journalInputSchema,
  journalPatchSchema,
  milestoneInputSchema,
  noteInputSchema,
  notePatchSchema,
  projectInputSchema,
  projectPatchSchema,
  tagNameSchema,
  type AttachmentInput,
  type IdeaInput,
  type JournalInput,
  type JournalPatch,
  type MilestoneInput,
  type NoteInput,
  type NotePatch,
  type ProjectInput,
} from '@/validation';

import {
  attachments,
  ideas,
  journalEntries,
  journalEntryTags,
  notes,
  noteTags,
  projectMilestones,
  projects,
  tags,
  tasks,
} from '../schema';
import {
  getSynced,
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
  type SyncTable,
} from './base';

export type Project = typeof projects.$inferSelect;
export type Milestone = typeof projectMilestones.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type JournalEntry = typeof journalEntries.$inferSelect;
export type Idea = typeof ideas.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
export type Tag = typeof tags.$inferSelect;

/* ------------------------------------------------------------------------------------------- */
/* Tags                                                                                         */
/* ------------------------------------------------------------------------------------------- */

export function createTagsRepo(ctx: RepoContext) {
  return {
    list(): Tag[] {
      return ctx.db
        .select()
        .from(tags)
        .where(liveRows(ctx, tags))
        .orderBy(asc(tags.name))
        .all() as Tag[];
    },
    /** The tag with this name (case-insensitive), created or revived if needed. */
    ensure(name: string): Tag {
      const clean = tagNameSchema.parse(name);
      const all = ctx.db.select().from(tags).where(eq(tags.userId, ctx.userId)).all() as Tag[];
      const found = all.find((t) => t.name.toLowerCase() === clean.toLowerCase());
      if (found?.deletedAt) return restoreSynced<Tag>(ctx, tags, found.id)!;
      return found ?? insertSynced<Tag>(ctx, tags, { name: clean });
    },
  };
}

type JoinTable = SyncTable & { tagId: SQLiteColumn };

/**
 * Replaces the tags of one entity through a join table: links new names, tombstones removed links,
 * revives a removed link instead of duplicating it (unique entity + tag).
 */
function setTags(
  ctx: RepoContext,
  join: JoinTable,
  entityColumn: SQLiteColumn,
  entityKey: string,
  entityId: string,
  names: readonly string[],
) {
  const tagRepo = createTagsRepo(ctx);
  const wanted = new Map<string, Tag>();
  for (const name of names) {
    if (!name.trim()) continue;
    const tag = tagRepo.ensure(name);
    wanted.set(tag.id, tag);
  }
  const links = ctx.db
    .select()
    .from(join)
    .where(and(eq(join.userId, ctx.userId), eq(entityColumn, entityId)))
    .all() as (Record<string, unknown> & { id: string; tagId: string; deletedAt: string | null })[];
  for (const link of links) {
    const keep = wanted.has(link.tagId);
    if (keep && link.deletedAt) restoreSynced(ctx, join, link.id);
    if (!keep && !link.deletedAt) softDeleteSynced(ctx, join, link.id);
    wanted.delete(link.tagId);
  }
  for (const tag of wanted.values())
    insertSynced(ctx, join, { [entityKey]: entityId, tagId: tag.id });
}

function tagNamesFor(
  ctx: RepoContext,
  join: JoinTable,
  entityColumn: SQLiteColumn,
  entityIds: readonly string[],
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!entityIds.length) return out;
  const rows = ctx.db
    .select({ entityId: entityColumn, name: tags.name })
    .from(join)
    .innerJoin(tags, eq(tags.id, join.tagId))
    .where(and(liveRows(ctx, join), isNull(tags.deletedAt), inArray(entityColumn, [...entityIds])))
    .orderBy(asc(tags.name))
    .all() as { entityId: string; name: string }[];
  for (const r of rows) out.set(r.entityId, [...(out.get(r.entityId) ?? []), r.name]);
  // SQLite orders by byte value ("W" before "h"); people expect alphabetical order.
  for (const list of out.values())
    list.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  return out;
}

/* ------------------------------------------------------------------------------------------- */
/* Projects and milestones                                                                      */
/* ------------------------------------------------------------------------------------------- */

export function createProjectsRepo(ctx: RepoContext) {
  return {
    get(id: string) {
      return getSynced<Project>(ctx, projects, id);
    },
    create(input: ProjectInput): Project {
      return insertSynced<Project>(ctx, projects, projectInputSchema.parse(input));
    },
    update(id: string, patch: Partial<ProjectInput>) {
      return updateSynced<Project>(ctx, projects, id, projectPatchSchema.parse(patch));
    },
    remove(id: string) {
      return softDeleteSynced(ctx, projects, id);
    },
    restore(id: string) {
      return restoreSynced<Project>(ctx, projects, id);
    },
    /** Not archived first by status order, then deadline, then manual order. */
    list(includeArchived = false): Project[] {
      const rows = ctx.db
        .select()
        .from(projects)
        .where(liveRows(ctx, projects))
        .orderBy(asc(projects.sortOrder), asc(projects.createdAt))
        .all() as Project[];
      return includeArchived ? rows : rows.filter((p) => p.status !== 'archived');
    },
    /** The project's tasks: ordinary task rows with `project_id` (SPEC §12.1). */
    tasks(projectId: string) {
      return ctx.db
        .select()
        .from(tasks)
        .where(and(liveRows(ctx, tasks), eq(tasks.projectId, projectId)))
        .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt))
        .all() as (typeof tasks.$inferSelect)[];
    },
  };
}

export function createMilestonesRepo(ctx: RepoContext) {
  return {
    list(projectId: string): Milestone[] {
      return ctx.db
        .select()
        .from(projectMilestones)
        .where(and(liveRows(ctx, projectMilestones), eq(projectMilestones.projectId, projectId)))
        .orderBy(asc(projectMilestones.sortOrder), asc(projectMilestones.createdAt))
        .all() as Milestone[];
    },
    add(input: MilestoneInput): Milestone {
      return insertSynced<Milestone>(ctx, projectMilestones, milestoneInputSchema.parse(input));
    },
    setDone(id: string, done: boolean) {
      return updateSynced<Milestone>(ctx, projectMilestones, id, {
        completedAt: done ? ctx.now() : null,
      });
    },
    update(id: string, patch: Partial<Omit<MilestoneInput, 'projectId'>>) {
      return updateSynced<Milestone>(
        ctx,
        projectMilestones,
        id,
        milestoneInputSchema.omit({ projectId: true }).partial().parse(patch),
      );
    },
    remove(id: string) {
      return softDeleteSynced(ctx, projectMilestones, id);
    },
    restore(id: string) {
      return restoreSynced<Milestone>(ctx, projectMilestones, id);
    },
  };
}

/* ------------------------------------------------------------------------------------------- */
/* Notes                                                                                        */
/* ------------------------------------------------------------------------------------------- */

export type NoteSort = 'updated' | 'created' | 'title';

export function createNotesRepo(ctx: RepoContext) {
  const repo = {
    get(id: string) {
      return getSynced<Note>(ctx, notes, id);
    },
    create(input: NoteInput = {}): Note {
      return insertSynced<Note>(ctx, notes, noteInputSchema.parse(input));
    },
    /** Autosave and edits. Returns undefined if the note was deleted meanwhile. */
    update(id: string, patch: NotePatch) {
      return updateSynced<Note>(ctx, notes, id, notePatchSchema.parse(patch));
    },
    setPinned(id: string, pinned: boolean) {
      return updateSynced<Note>(ctx, notes, id, { pinned });
    },
    setArchived(id: string, archived: boolean) {
      return updateSynced<Note>(ctx, notes, id, { archivedAt: archived ? ctx.now() : null });
    },
    remove(id: string) {
      return softDeleteSynced(ctx, notes, id);
    },
    restore(id: string) {
      return restoreSynced<Note>(ctx, notes, id);
    },
    duplicate(id: string): Note | undefined {
      const n = getSynced<Note>(ctx, notes, id);
      if (!n) return undefined;
      const copy = repo.create({
        title: n.title,
        bodyMd: n.bodyMd,
        projectId: n.projectId,
        categoryId: n.categoryId,
      });
      repo.setTags(copy.id, repo.tagsOf(id));
      return copy;
    },
    setTags(id: string, names: readonly string[]) {
      setTags(ctx, noteTags, noteTags.noteId, 'noteId', id, names);
    },
    tagsOf(id: string): string[] {
      return tagNamesFor(ctx, noteTags, noteTags.noteId, [id]).get(id) ?? [];
    },
    /**
     * Library listing: archived or active notes, optional text search (title and body), tag and
     * project filters; pinned first, then the chosen sort.
     */
    list(
      options: {
        archived?: boolean;
        query?: string;
        tag?: string | null;
        projectId?: string | null;
        sort?: NoteSort;
      } = {},
    ): (Note & { tags: string[] })[] {
      const conditions = [
        liveRows(ctx, notes),
        options.archived ? isNotNull(notes.archivedAt) : isNull(notes.archivedAt),
      ];
      const q = options.query?.trim();
      if (q) {
        const pattern = `%${q}%`;
        conditions.push(or(like(notes.title, pattern), like(notes.bodyMd, pattern)));
      }
      if (options.projectId) conditions.push(eq(notes.projectId, options.projectId));
      const order =
        options.sort === 'created'
          ? desc(notes.createdAt)
          : options.sort === 'title'
            ? asc(notes.title)
            : desc(notes.updatedAt);
      const rows = ctx.db
        .select()
        .from(notes)
        .where(and(...conditions))
        .orderBy(desc(notes.pinned), order)
        .all() as Note[];
      const tagMap = tagNamesFor(
        ctx,
        noteTags,
        noteTags.noteId,
        rows.map((r) => r.id),
      );
      const withTags = rows.map((r) => ({ ...r, tags: tagMap.get(r.id) ?? [] }));
      if (options.sort === 'title') {
        withTags.sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) ||
            (a.title || derivedTitle(a.bodyMd)).localeCompare(b.title || derivedTitle(b.bodyMd)),
        );
      }
      return options.tag ? withTags.filter((n) => n.tags.includes(options.tag!)) : withTags;
    },
  };
  return repo;
}

/* ------------------------------------------------------------------------------------------- */
/* Journal                                                                                      */
/* ------------------------------------------------------------------------------------------- */

export function createJournalRepo(ctx: RepoContext) {
  const repo = {
    get(id: string) {
      return getSynced<JournalEntry>(ctx, journalEntries, id);
    },
    create(input: JournalInput): JournalEntry {
      return insertSynced<JournalEntry>(ctx, journalEntries, journalInputSchema.parse(input));
    },
    update(id: string, patch: JournalPatch) {
      return updateSynced<JournalEntry>(ctx, journalEntries, id, journalPatchSchema.parse(patch));
    },
    remove(id: string) {
      return softDeleteSynced(ctx, journalEntries, id);
    },
    restore(id: string) {
      return restoreSynced<JournalEntry>(ctx, journalEntries, id);
    },
    setTags(id: string, names: readonly string[]) {
      setTags(ctx, journalEntryTags, journalEntryTags.journalEntryId, 'journalEntryId', id, names);
    },
    tagsOf(id: string): string[] {
      return (
        tagNamesFor(ctx, journalEntryTags, journalEntryTags.journalEntryId, [id]).get(id) ?? []
      );
    },
    /** Newest first, with filters (SPEC §12.3: tag, mood, date range, text). */
    list(
      options: {
        query?: string;
        tag?: string | null;
        mood?: number | null;
        from?: string | null;
        to?: string | null;
      } = {},
    ): (JournalEntry & { tags: string[] })[] {
      const rows = ctx.db
        .select()
        .from(journalEntries)
        .where(liveRows(ctx, journalEntries))
        .orderBy(desc(journalEntries.entryDate), desc(journalEntries.createdAt))
        .all() as JournalEntry[];
      const q = options.query?.trim().toLowerCase();
      const filtered = rows.filter(
        (r) =>
          (!q || r.title.toLowerCase().includes(q) || r.bodyMd.toLowerCase().includes(q)) &&
          (!options.mood || r.mood === options.mood) &&
          (!options.from || r.entryDate >= options.from) &&
          (!options.to || r.entryDate <= options.to),
      );
      const tagMap = tagNamesFor(
        ctx,
        journalEntryTags,
        journalEntryTags.journalEntryId,
        filtered.map((r) => r.id),
      );
      const withTags = filtered.map((r) => ({ ...r, tags: tagMap.get(r.id) ?? [] }));
      return options.tag ? withTags.filter((e) => e.tags.includes(options.tag!)) : withTags;
    },
  };
  return repo;
}

/* ------------------------------------------------------------------------------------------- */
/* Ideas                                                                                        */
/* ------------------------------------------------------------------------------------------- */

export type ConvertTarget = 'note' | 'task' | 'project';

export function createIdeasRepo(ctx: RepoContext) {
  const repo = {
    get(id: string) {
      return getSynced<Idea>(ctx, ideas, id);
    },
    create(input: IdeaInput): Idea {
      return insertSynced<Idea>(ctx, ideas, ideaInputSchema.parse(input));
    },
    update(id: string, patch: Partial<IdeaInput>) {
      return updateSynced<Idea>(ctx, ideas, id, ideaPatchSchema.parse(patch));
    },
    setArchived(id: string, archived: boolean) {
      return updateSynced<Idea>(ctx, ideas, id, { archivedAt: archived ? ctx.now() : null });
    },
    remove(id: string) {
      return softDeleteSynced(ctx, ideas, id);
    },
    restore(id: string) {
      return restoreSynced<Idea>(ctx, ideas, id);
    },
    list(archived = false): Idea[] {
      return ctx.db
        .select()
        .from(ideas)
        .where(
          and(
            liveRows(ctx, ideas),
            archived ? isNotNull(ideas.archivedAt) : isNull(ideas.archivedAt),
          ),
        )
        .orderBy(desc(ideas.createdAt))
        .all() as Idea[];
    },
    /**
     * Converts an idea (SPEC §12.4): creates the note / task (Inbox) / project from its title and
     * text, links it (`converted_to_type`, `converted_to_id`) and archives the idea, so the content
     * lives in one place. Converting an already converted idea returns the existing link.
     */
    convert(id: string, target: ConvertTarget): { type: ConvertTarget; id: string } | undefined {
      const idea = getSynced<Idea>(ctx, ideas, id);
      if (!idea) return undefined;
      if (idea.convertedToType && idea.convertedToId) {
        return { type: idea.convertedToType as ConvertTarget, id: idea.convertedToId };
      }
      let createdId: string;
      if (target === 'note') {
        createdId = createNotesRepo(ctx).create({
          title: idea.title,
          bodyMd: idea.body ?? '',
        }).id;
      } else if (target === 'task') {
        createdId = insertSynced<{ id: string }>(ctx, tasks, {
          title: idea.title,
          description: idea.body ?? null,
        }).id;
      } else {
        createdId = createProjectsRepo(ctx).create({
          name: idea.title,
          description: idea.body ?? null,
        }).id;
      }
      updateSynced<Idea>(ctx, ideas, id, {
        convertedToType: target,
        convertedToId: createdId,
        archivedAt: ctx.now(),
      });
      return { type: target, id: createdId };
    },
  };
  return repo;
}

/* ------------------------------------------------------------------------------------------- */
/* Attachments                                                                                  */
/* ------------------------------------------------------------------------------------------- */

export function createAttachmentsRepo(ctx: RepoContext) {
  return {
    list(entityType: AttachmentInput['entityType'], entityId: string): Attachment[] {
      return ctx.db
        .select()
        .from(attachments)
        .where(
          and(
            liveRows(ctx, attachments),
            eq(attachments.entityType, entityType),
            eq(attachments.entityId, entityId),
          ),
        )
        .orderBy(asc(attachments.createdAt))
        .all() as Attachment[];
    },
    add(input: AttachmentInput): Attachment {
      return insertSynced<Attachment>(ctx, attachments, attachmentInputSchema.parse(input));
    },
    remove(id: string) {
      return softDeleteSynced(ctx, attachments, id);
    },
    restore(id: string) {
      return restoreSynced<Attachment>(ctx, attachments, id);
    },
  };
}
