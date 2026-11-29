import { sql } from 'drizzle-orm';

import { buildFtsQuery, excerpt, matchesAll, queryTerms, type SearchType } from '@/domain/search';

import { categories, events, goals, habits, ideas, projects, tasks, transactions } from '../schema';
import { liveRows, type RepoContext } from './base';

export type SearchResult = {
  type: SearchType;
  id: string;
  title: string;
  /** Second line: date, project, excerpt… */
  detail: string | null;
  /** Date used for ordering within a type (most recent first). */
  date: string | null;
  /** Transactions only: the amount, formatted (or hidden) by the screen. */
  /** Events only: no clock time to show. */
  allDay?: boolean;
  money?: { amountMinor: number; currency: string; kind: 'income' | 'expense' };
};

const PER_TYPE = 20;

/**
 * Global search (SPEC §15) over tasks, events, notes, journal entries, ideas, projects, goals,
 * habits and transactions. Notes and journal use FTS5 (migration 0002); the rest is matched in JS
 * on their short fields. The caller decides which types are allowed (journal / finance locks).
 */
export function createSearchRepo(ctx: RepoContext) {
  const short = <T extends Record<string, unknown>>(table: Parameters<typeof liveRows>[1]) =>
    ctx.db.select().from(table).where(liveRows(ctx, table)).all() as T[];

  return {
    search(query: string, types: readonly SearchType[]): SearchResult[] {
      const terms = queryTerms(query);
      const fts = buildFtsQuery(query);
      if (!terms.length || !fts) return [];
      const allow = new Set(types);
      const out: SearchResult[] = [];
      const add = (rows: SearchResult[]) =>
        out.push(
          ...rows.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, PER_TYPE),
        );

      if (allow.has('tasks')) {
        add(
          short<typeof tasks.$inferSelect>(tasks)
            .filter((r) => matchesAll(terms, r.title, r.description))
            .map((r) => ({
              type: 'tasks',
              id: r.id,
              title: r.title,
              detail: r.date,
              date: r.date ?? r.createdAt,
            })),
        );
      }
      if (allow.has('events')) {
        add(
          short<typeof events.$inferSelect>(events)
            .filter((r) => matchesAll(terms, r.title, r.location, r.description))
            .map((r) => ({
              type: 'events',
              id: r.id,
              title: r.title,
              detail: r.location,
              date: r.startAt,
              allDay: r.allDay,
            })),
        );
      }
      if (allow.has('notes')) {
        const rows = ctx.db.all<{ id: string; title: string; body: string; updated: string }>(sql`
          select n.id as id, n.title as title, n.body_md as body, n.updated_at as updated
          from notes_fts f join notes n on n.id = f.note_id
          where notes_fts match ${fts} and n.user_id = ${ctx.userId} and n.deleted_at is null
          order by rank limit ${PER_TYPE}`);
        add(
          rows.map((r) => ({
            type: 'notes',
            id: r.id,
            title: r.title,
            detail: excerpt(r.body, terms),
            date: r.updated,
          })),
        );
      }
      if (allow.has('journal')) {
        const rows = ctx.db.all<{ id: string; title: string; body: string; day: string }>(sql`
          select j.id as id, j.title as title, j.body_md as body, j.entry_date as day
          from journal_fts f join journal_entries j on j.id = f.entry_id
          where journal_fts match ${fts} and j.user_id = ${ctx.userId} and j.deleted_at is null
          order by rank limit ${PER_TYPE}`);
        add(
          rows.map((r) => ({
            type: 'journal',
            id: r.id,
            title: r.title,
            detail: excerpt(r.body, terms),
            date: r.day,
          })),
        );
      }
      if (allow.has('ideas')) {
        add(
          short<typeof ideas.$inferSelect>(ideas)
            .filter((r) => matchesAll(terms, r.title, r.body))
            .map((r) => ({
              type: 'ideas',
              id: r.id,
              title: r.title,
              detail: r.body ? excerpt(r.body, terms) : null,
              date: r.createdAt,
            })),
        );
      }
      if (allow.has('projects')) {
        add(
          short<typeof projects.$inferSelect>(projects)
            .filter((r) => matchesAll(terms, r.name, r.description))
            .map((r) => ({
              type: 'projects',
              id: r.id,
              title: r.name,
              detail: r.deadline,
              date: r.updatedAt,
            })),
        );
      }
      if (allow.has('goals')) {
        add(
          short<typeof goals.$inferSelect>(goals)
            .filter((r) => matchesAll(terms, r.name, r.description, r.motivation))
            .map((r) => ({
              type: 'goals',
              id: r.id,
              title: r.name,
              detail: r.targetDate,
              date: r.updatedAt,
            })),
        );
      }
      if (allow.has('habits')) {
        add(
          short<typeof habits.$inferSelect>(habits)
            .filter((r) => matchesAll(terms, r.name))
            .map((r) => ({
              type: 'habits',
              id: r.id,
              title: r.name,
              detail: null,
              date: r.updatedAt,
            })),
        );
      }
      if (allow.has('transactions')) {
        const names = new Map(
          short<typeof categories.$inferSelect>(categories).map((c) => [c.id, c.name]),
        );
        add(
          short<typeof transactions.$inferSelect>(transactions)
            .filter((r) =>
              matchesAll(terms, r.description, r.categoryId ? names.get(r.categoryId) : null),
            )
            .map((r) => ({
              type: 'transactions',
              id: r.id,
              title: r.description || (r.categoryId ? (names.get(r.categoryId) ?? '') : ''),
              detail: r.occurredOn,
              date: r.occurredOn,
              money: { amountMinor: r.amountMinor, currency: r.currency, kind: r.kind },
            })),
        );
      }
      return out;
    },
  };
}
