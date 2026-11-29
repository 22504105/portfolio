import { eq } from 'drizzle-orm';

import { profilePatchSchema, type ProfilePatch } from '@/validation';

import { profiles } from '../schema';
import { insertPlaceholder, updateSynced, type RepoContext } from './base';

export type Profile = typeof profiles.$inferSelect;

export function createProfilesRepo(ctx: RepoContext) {
  const find = () =>
    ctx.db.select().from(profiles).where(eq(profiles.userId, ctx.userId)).get() as
      Profile | undefined;

  return {
    /** The user's single profile row, created on first access. */
    getOrCreate(): Profile {
      return find() ?? insertPlaceholder<Profile>(ctx, profiles, { displayName: '' });
    },
    update(patch: ProfilePatch): Profile {
      const data = profilePatchSchema.parse(patch);
      const profile = this.getOrCreate();
      return updateSynced<Profile>(ctx, profiles, profile.id, data) ?? profile;
    },
  };
}
