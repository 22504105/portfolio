import type { Repositories } from '@/db/repositories';
import { categorySeeds, type DefaultHabitCategory, type Interest } from '@/domain/onboarding';
import type { OnboardingDraft } from '@/stores/onboarding';

export type CategoryLabels = {
  interest: (key: Interest) => string;
  habit: (key: DefaultHabitCategory) => string;
};

/**
 * Saves onboarding (SPEC §9.1): profile name, preferences (language, planning, currency,
 * interests), the matching categories, and finally `onboarded_at` — written last so an
 * interrupted save simply shows onboarding again. Safe to repeat: categories are unique per
 * (user, scope, name) and the repository returns the existing one.
 */
export function completeOnboarding(
  repos: Repositories,
  draft: OnboardingDraft,
  labels: CategoryLabels,
  now: string,
): void {
  repos.profiles.update({ displayName: draft.name.trim() });
  repos.preferences.update({
    language: draft.language,
    weekStart: draft.weekStart,
    timeFormat: draft.timeFormat,
    plannerStart: draft.plannerStart,
    plannerEnd: draft.plannerEnd,
    currency: draft.currency,
    interests: draft.interests,
  });
  for (const seed of categorySeeds(draft.interests)) {
    repos.categories.create({
      scope: seed.scope,
      name: seed.source === 'interest' ? labels.interest(seed.key) : labels.habit(seed.key),
      isDefault: true,
      sortOrder: seed.sortOrder,
    });
  }
  repos.preferences.update({ onboardedAt: now });
}
