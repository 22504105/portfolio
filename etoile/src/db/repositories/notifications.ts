import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

import {
  CATEGORY_DEFAULTS,
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type Settings,
} from '@/domain/notifications';

import { notificationSettings, reminders } from '../schema';
import {
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
} from './base';

export type Reminder = typeof reminders.$inferSelect;
type SettingRow = typeof notificationSettings.$inferSelect;

const offsetsSchema = z
  .array(
    z
      .number()
      .int()
      .min(0)
      .max(60 * 24 * 30),
  )
  .max(5);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
type EntityType = 'event' | 'task';

/**
 * Reminders attached to events and timed tasks (SPEC §16): offsets in minutes before the start,
 * one row per offset. `set` replaces an entity's reminders (removed offsets become tombstones so
 * other devices drop them too).
 */
export function createRemindersRepo(ctx: RepoContext) {
  const repo = {
    offsets(entityType: EntityType, entityId: string): number[] {
      return (
        ctx.db
          .select()
          .from(reminders)
          .where(
            and(
              liveRows(ctx, reminders),
              eq(reminders.entityType, entityType),
              eq(reminders.entityId, entityId),
            ),
          )
          .all() as Reminder[]
      )
        .map((r) => r.offsetMinutes ?? 0)
        .sort((a, b) => a - b);
    },
    set(entityType: EntityType, entityId: string, offsets: number[]): void {
      const wanted = [...new Set(offsetsSchema.parse(offsets))];
      const rows = ctx.db
        .select()
        .from(reminders)
        .where(
          and(
            eq(reminders.userId, ctx.userId),
            eq(reminders.entityType, entityType),
            eq(reminders.entityId, entityId),
          ),
        )
        .all() as Reminder[];
      for (const row of rows) {
        const keep = wanted.includes(row.offsetMinutes ?? 0);
        if (!keep && !row.deletedAt) softDeleteSynced(ctx, reminders, row.id);
        if (keep && row.deletedAt) restoreSynced(ctx, reminders, row.id);
      }
      for (const offset of wanted) {
        if (!rows.some((r) => (r.offsetMinutes ?? 0) === offset)) {
          insertSynced(ctx, reminders, {
            entityType,
            entityId,
            offsetMinutes: offset,
            remindAt: null,
          });
        }
      }
    },
    /** Offsets per entity id, for building the notification plan. */
    byEntity(entityType: EntityType, ids: string[]): Map<string, number[]> {
      const map = new Map<string, number[]>();
      if (!ids.length) return map;
      for (let i = 0; i < ids.length; i += 500) {
        const rows = ctx.db
          .select()
          .from(reminders)
          .where(
            and(
              liveRows(ctx, reminders),
              eq(reminders.entityType, entityType),
              inArray(reminders.entityId, ids.slice(i, i + 500)),
            ),
          )
          .all() as Reminder[];
        for (const r of rows) {
          map.set(r.entityId, [...(map.get(r.entityId) ?? []), r.offsetMinutes ?? 0]);
        }
      }
      return map;
    },
  };
  return repo;
}

/** Per-category notification settings (SPEC §16, §18): on/off and default time. */
export function createNotificationSettingsRepo(ctx: RepoContext) {
  const read = () =>
    ctx.db
      .select()
      .from(notificationSettings)
      .where(liveRows(ctx, notificationSettings))
      .all() as SettingRow[];
  return {
    all(): Settings {
      const rows = read();
      const out = { ...CATEGORY_DEFAULTS } as Settings;
      for (const c of NOTIFICATION_CATEGORIES) {
        const row = rows.find((r) => r.category === c);
        if (row) out[c] = { enabled: row.enabled, time: row.time ?? CATEGORY_DEFAULTS[c].time };
      }
      return out;
    },
    set(category: NotificationCategory, patch: { enabled?: boolean; time?: string | null }): void {
      if (patch.time) hhmm.parse(patch.time);
      const row = read().find((r) => r.category === category);
      if (row) {
        updateSynced(ctx, notificationSettings, row.id, patch);
      } else {
        insertSynced(ctx, notificationSettings, {
          category,
          enabled: patch.enabled ?? CATEGORY_DEFAULTS[category].enabled,
          time: patch.time === undefined ? CATEGORY_DEFAULTS[category].time : patch.time,
        });
      }
    },
  };
}
