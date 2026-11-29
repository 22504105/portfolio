import { eq } from 'drizzle-orm';

import { preferencesPatchSchema, type PreferencesPatch } from '@/validation';

import { userPreferences } from '../schema';
import { insertPlaceholder, updateSynced, type RepoContext } from './base';

type Row = typeof userPreferences.$inferSelect;

/** Preferences with JSON columns decoded. */
export type Preferences = Omit<Row, 'defaultReminders' | 'dashboardLayout' | 'interests'> & {
  defaultReminders: number[];
  dashboardLayout: { section: string; hidden: boolean }[];
  interests: string[];
};

const JSON_FIELDS = ['defaultReminders', 'dashboardLayout', 'interests'] as const;

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function decodePreferences(row: Row): Preferences {
  return {
    ...row,
    defaultReminders: parseJson(row.defaultReminders, []),
    dashboardLayout: parseJson(row.dashboardLayout, []),
    interests: parseJson(row.interests, []),
  };
}

export function createPreferencesRepo(ctx: RepoContext) {
  const find = () =>
    ctx.db.select().from(userPreferences).where(eq(userPreferences.userId, ctx.userId)).get() as
      Row | undefined;

  return {
    /** The single preferences row for this user, created with defaults on first access. */
    get(): Preferences {
      return decodePreferences(find() ?? insertPlaceholder<Row>(ctx, userPreferences, {}));
    },
    update(patch: PreferencesPatch): Preferences {
      const data: Record<string, unknown> = { ...preferencesPatchSchema.parse(patch) };
      for (const field of JSON_FIELDS) {
        if (data[field] !== undefined) data[field] = JSON.stringify(data[field]);
      }
      const current = find() ?? insertPlaceholder<Row>(ctx, userPreferences, {});
      return decodePreferences(
        updateSynced<Row>(ctx, userPreferences, current.id, data) ?? current,
      );
    },
  };
}
