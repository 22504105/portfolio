import type { RepoContext } from './base';
import { createCategoriesRepo } from './categories';
import { createHabitLogsRepo, createHabitsRepo } from './habits';
import { createPreferencesRepo } from './preferences';
import { createProfilesRepo } from './profiles';
import { createTasksRepo } from './tasks';

export type { RepoContext } from './base';
export type { Category, CategoryScope } from './categories';
export type { Habit, HabitLog, HabitPause } from './habits';
export type { Preferences } from './preferences';
export type { Profile } from './profiles';
export type { Task } from './tasks';

/** All repositories bound to one database and user. UI code only talks to these. */
export function createRepositories(ctx: RepoContext) {
  return {
    profiles: createProfilesRepo(ctx),
    preferences: createPreferencesRepo(ctx),
    categories: createCategoriesRepo(ctx),
    tasks: createTasksRepo(ctx),
    habits: createHabitsRepo(ctx),
    habitLogs: createHabitLogsRepo(ctx),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
