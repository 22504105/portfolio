/**
 * Onboarding choices (SPEC §9.1) and the categories they create. Category names are written in
 * the language chosen during onboarding; afterwards they are the user's own data and can be renamed.
 */

export const INTERESTS = [
  'university',
  'graphicDesign',
  'fashion',
  'music',
  'acting',
  'contentCreation',
  'career',
  'wellness',
  'personalGrowth',
  'finance',
] as const;
export type Interest = (typeof INTERESTS)[number];

export function isInterest(value: string): value is Interest {
  return (INTERESTS as readonly string[]).includes(value);
}

/** Habit categories offered in the habit form (approved design 20-create-habit). */
export const DEFAULT_HABIT_CATEGORIES = [
  'wellness',
  'study',
  'creative',
  'health',
  'personal',
] as const;
export type DefaultHabitCategory = (typeof DEFAULT_HABIT_CATEGORIES)[number];

/** Currencies offered in onboarding; any ISO 4217 code can be stored. */
export const ONBOARDING_CURRENCIES = ['EUR', 'USD', 'GBP', 'RUB', 'BYN', 'TRY'] as const;

export type CategorySeed =
  | { scope: 'project' | 'idea' | 'task'; source: 'interest'; key: Interest; sortOrder: number }
  | { scope: 'habit'; source: 'habit'; key: DefaultHabitCategory; sortOrder: number };

/**
 * Categories created when onboarding finishes: every chosen interest becomes a project, idea and
 * task category (in the order shown on the interests screen); the habit form gets its five
 * defaults. Unknown or duplicate interests are ignored.
 */
export function categorySeeds(interests: readonly string[]): CategorySeed[] {
  const chosen = INTERESTS.filter((i) => interests.includes(i));
  const seeds: CategorySeed[] = [];
  for (const scope of ['project', 'idea', 'task'] as const) {
    chosen.forEach((key, sortOrder) => seeds.push({ scope, source: 'interest', key, sortOrder }));
  }
  DEFAULT_HABIT_CATEGORIES.forEach((key, sortOrder) =>
    seeds.push({ scope: 'habit', source: 'habit', key, sortOrder }),
  );
  return seeds;
}

/** Planner hours offered by the onboarding pickers: whole hours. */
export function plannerHourOptions(): string[] {
  return Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
}
