import { and, asc, eq } from 'drizzle-orm';

import { categoryInputSchema, categoryPatchSchema, type CategoryInput } from '@/validation';

import { categories, CATEGORY_SCOPES } from '../schema';
import {
  insertSynced,
  liveRows,
  restoreSynced,
  softDeleteSynced,
  updateSynced,
  type RepoContext,
} from './base';

export type Category = typeof categories.$inferSelect;
export type CategoryScope = (typeof CATEGORY_SCOPES)[number];

export function createCategoriesRepo(ctx: RepoContext) {
  return {
    list(scope: CategoryScope): Category[] {
      return ctx.db
        .select()
        .from(categories)
        .where(and(liveRows(ctx, categories), eq(categories.scope, scope)))
        .orderBy(asc(categories.sortOrder), asc(categories.name))
        .all() as Category[];
    },
    /**
     * Creates a category. A deleted category with the same (scope, name) is restored instead,
     * because the name is unique per user and scope.
     */
    create(input: CategoryInput): Category {
      const data = categoryInputSchema.parse(input);
      const tombstone = ctx.db
        .select()
        .from(categories)
        .where(
          and(
            eq(categories.userId, ctx.userId),
            eq(categories.scope, data.scope),
            eq(categories.name, data.name),
          ),
        )
        .get() as Category | undefined;
      if (tombstone?.deletedAt)
        return restoreSynced<Category>(ctx, categories, tombstone.id, data)!;
      if (tombstone) return tombstone;
      return insertSynced<Category>(ctx, categories, data);
    },
    update(id: string, patch: Partial<Omit<CategoryInput, 'scope'>>) {
      return updateSynced<Category>(ctx, categories, id, categoryPatchSchema.parse(patch));
    },
    remove(id: string) {
      return softDeleteSynced(ctx, categories, id);
    },
  };
}
