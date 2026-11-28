import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';

import { addDays, diffDays } from '@/domain/dates';
import { fromWall, splitSeries, toWall } from '@/domain/recurrence';
import {
  eventInputSchema,
  eventPatchSchema,
  occurrencePatchSchema,
  type EventInput,
  type EventPatch,
  type OccurrencePatch,
} from '@/validation';

import { eventExceptions, events } from '../schema';
import {
  getSynced,
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
} from './base';

export type EventRow = typeof events.$inferSelect;
export type EventException = typeof eventExceptions.$inferSelect;

/** Which occurrences an edit or delete of a recurring event applies to (SPEC §5.5). */
export type EditScope = 'this' | 'following' | 'all';

const normalize = (value: string) => new Date(Date.parse(value)).toISOString();

export function createEventsRepo(ctx: RepoContext) {
  const findException = (eventId: string, originalStartAt: string) =>
    ctx.db
      .select()
      .from(eventExceptions)
      .where(
        and(
          eq(eventExceptions.userId, ctx.userId),
          eq(eventExceptions.eventId, eventId),
          eq(eventExceptions.originalStartAt, normalize(originalStartAt)),
        ),
      )
      .get() as EventException | undefined;

  /** Creates or updates the exception row for one occurrence (unique per event + original). */
  const upsertException = (
    eventId: string,
    originalStartAt: string,
    fields: Partial<EventException>,
  ): EventException => {
    const existing = findException(eventId, originalStartAt);
    if (!existing) {
      return insertSynced<EventException>(ctx, eventExceptions, {
        eventId,
        originalStartAt: normalize(originalStartAt),
        ...fields,
      });
    }
    if (existing.deletedAt) {
      return restoreSynced<EventException>(ctx, eventExceptions, existing.id, fields)!;
    }
    return updateSynced<EventException>(ctx, eventExceptions, existing.id, fields)!;
  };

  const repo = {
    get(id: string) {
      return getSynced<EventRow>(ctx, events, id);
    },
    create(input: EventInput): EventRow {
      return insertSynced<EventRow>(ctx, events, eventInputSchema.parse(input));
    },
    update(id: string, patch: EventPatch) {
      return updateSynced<EventRow>(ctx, events, id, eventPatchSchema.parse(patch));
    },
    /** Deletes the whole event (series) and its exceptions. */
    remove(id: string) {
      const exceptions = repo.listExceptions([id]);
      // The event first: its tombstone time marks which exceptions were removed with it (Undo).
      if (!softDeleteSynced(ctx, events, id)) return false;
      for (const ex of exceptions) softDeleteSynced(ctx, eventExceptions, ex.id);
      return true;
    },
    /** Undo of remove: brings back the event and the exceptions deleted with it. */
    restore(id: string) {
      const before = ctx.db
        .select()
        .from(events)
        .where(and(eq(events.userId, ctx.userId), eq(events.id, id)))
        .get() as EventRow | undefined;
      if (!before?.deletedAt) return before;
      // Only the exceptions tombstoned with the event (at or after its tombstone; earlier ones were
      // deleted on purpose before).
      const deletedWith = ctx.db
        .select()
        .from(eventExceptions)
        .where(
          and(
            eq(eventExceptions.userId, ctx.userId),
            eq(eventExceptions.eventId, id),
            gte(eventExceptions.deletedAt, before.deletedAt),
          ),
        )
        .all() as EventException[];
      const row = restoreSynced<EventRow>(ctx, events, id);
      for (const ex of deletedWith) restoreSynced(ctx, eventExceptions, ex.id);
      return row;
    },
    duplicate(id: string): EventRow | undefined {
      const e = getSynced<EventRow>(ctx, events, id);
      if (!e) return undefined;
      return repo.create({
        title: e.title,
        description: e.description,
        location: e.location,
        allDay: e.allDay,
        startAt: e.startAt,
        endAt: e.endAt,
        timezone: e.timezone,
        categoryId: e.categoryId,
        color: e.color,
        rrule: e.rrule,
      });
    },
    /**
     * Events that can have an occurrence in [fromIso, toIso): one-off events overlapping it and
     * recurring series that started before its end (expansion decides the rest).
     */
    listForRange(fromIso: string, toIso: string): EventRow[] {
      return ctx.db
        .select()
        .from(events)
        .where(
          and(
            liveRows(ctx, events),
            or(
              and(isNull(events.rrule), lt(events.startAt, toIso), gt(events.endAt, fromIso)),
              and(
                isNull(events.rrule),
                eq(events.startAt, events.endAt),
                eq(events.startAt, fromIso),
              ),
              and(isNotNull(events.rrule), lt(events.startAt, toIso)),
            ),
          ),
        )
        .orderBy(asc(events.startAt))
        .all() as EventRow[];
    },
    listExceptions(eventIds: readonly string[]): EventException[] {
      if (!eventIds.length) return [];
      return ctx.db
        .select()
        .from(eventExceptions)
        .where(and(liveRows(ctx, eventExceptions), inArray(eventExceptions.eventId, [...eventIds])))
        .all() as EventException[];
    },

    /**
     * Edits one occurrence or the series.
     * - `this`: an exception row with the changed fields;
     * - `following`: the series ends before this occurrence and a new series starts here with the
     *   changes (first occurrence → same as `all`);
     * - `all`: the series itself; a time change moves every occurrence by the same amount.
     * Returns the id of the event that now holds the occurrence.
     */
    editOccurrence(
      eventId: string,
      occurrence: { originalStartAt: string; startAt: string; endAt: string },
      patch: OccurrencePatch & {
        rrule?: string | null;
        allDay?: boolean;
        categoryId?: string | null;
      },
      scope: EditScope,
    ): string | undefined {
      const event = getSynced<EventRow>(ctx, events, eventId);
      if (!event) return undefined;
      const fields = occurrencePatchSchema.parse(patch);

      if (!event.rrule || scope === 'all') {
        return repo.applyToSeries(event, occurrence, {
          ...fields,
          rrule: patch.rrule,
          allDay: patch.allDay,
          categoryId: patch.categoryId,
        });
      }
      if (scope === 'this') {
        upsertException(eventId, occurrence.originalStartAt, {
          title: fields.title ?? null,
          startAt: fields.startAt ?? null,
          endAt: fields.endAt ?? null,
          location: fields.location ?? null,
          description: fields.description ?? null,
          isCancelled: false,
        });
        return eventId;
      }
      const split = splitSeries(event, occurrence.originalStartAt);
      if (!split) {
        return repo.applyToSeries(event, occurrence, {
          ...fields,
          rrule: patch.rrule,
          allDay: patch.allDay,
          categoryId: patch.categoryId,
        });
      }
      updateSynced<EventRow>(ctx, events, eventId, { rrule: split.oldRrule });
      const created = repo.create({
        title: fields.title ?? event.title,
        description: fields.description !== undefined ? fields.description : event.description,
        location: fields.location !== undefined ? fields.location : event.location,
        allDay: patch.allDay ?? event.allDay,
        startAt: fields.startAt ?? occurrence.startAt,
        endAt: fields.endAt ?? occurrence.endAt,
        timezone: event.timezone,
        categoryId: patch.categoryId !== undefined ? patch.categoryId : event.categoryId,
        color: event.color,
        rrule: patch.rrule !== undefined ? patch.rrule : split.newRrule,
      });
      return created.id;
    },

    /**
     * Series-level edit. A new time for the chosen occurrence becomes the series' time: the series
     * start keeps its own day (shifted by as many days as the occurrence moved) and takes the new
     * wall-clock time and length — so it works across DST and when switching all-day on or off.
     */
    applyToSeries(
      event: EventRow,
      occurrence: { originalStartAt?: string; startAt: string; endAt: string },
      patch: OccurrencePatch & {
        rrule?: string | null;
        allDay?: boolean;
        categoryId?: string | null;
      },
    ): string {
      const update: EventPatch = {};
      if (patch.title !== undefined) update.title = patch.title;
      if (patch.location !== undefined) update.location = patch.location;
      if (patch.description !== undefined) update.description = patch.description;
      if (patch.rrule !== undefined) update.rrule = patch.rrule;
      if (patch.allDay !== undefined) update.allDay = patch.allDay;
      if (patch.categoryId !== undefined) update.categoryId = patch.categoryId;
      if (patch.startAt || patch.endAt) {
        const oldZone = event.allDay ? 'UTC' : event.timezone;
        const newZone = (patch.allDay ?? event.allDay) ? 'UTC' : event.timezone;
        const newStart = patch.startAt ?? occurrence.startAt;
        const newEnd = patch.endAt ?? occurrence.endAt;
        // How many days after the series start the edited occurrence originally was.
        const offsetDays = diffDays(
          toWall(event.startAt, oldZone).day,
          toWall(occurrence.originalStartAt ?? occurrence.startAt, oldZone).day,
        );
        const wall = toWall(newStart, newZone);
        const seriesStart = fromWall({ ...wall, day: addDays(wall.day, -offsetDays) }, newZone);
        update.startAt = new Date(seriesStart).toISOString();
        update.endAt = new Date(
          seriesStart + Math.max(0, Date.parse(newEnd) - Date.parse(newStart)),
        ).toISOString();
      }
      updateSynced<EventRow>(ctx, events, event.id, eventPatchSchema.parse(update));
      return event.id;
    },

    /**
     * Deletes one occurrence (cancelled exception), this and the following (series ends before it;
     * the first occurrence deletes the series), or the whole series.
     */
    deleteOccurrence(eventId: string, originalStartAt: string, scope: EditScope): boolean {
      const event = getSynced<EventRow>(ctx, events, eventId);
      if (!event) return false;
      if (!event.rrule || scope === 'all') return repo.remove(eventId);
      if (scope === 'this') {
        upsertException(eventId, originalStartAt, { isCancelled: true });
        return true;
      }
      const split = splitSeries(event, originalStartAt);
      if (!split) return repo.remove(eventId);
      updateSynced<EventRow>(ctx, events, eventId, { rrule: split.oldRrule });
      return true;
    },

    /** Undo of a single-occurrence delete. */
    uncancelOccurrence(eventId: string, originalStartAt: string) {
      const ex = findException(eventId, originalStartAt);
      if (!ex) return;
      if (ex.title || ex.startAt || ex.endAt || ex.location || ex.description) {
        updateSynced(ctx, eventExceptions, ex.id, { isCancelled: false });
      } else {
        softDeleteSynced(ctx, eventExceptions, ex.id);
      }
    },
  };
  return repo;
}
