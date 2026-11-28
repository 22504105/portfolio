import type { RepoContext } from './base';
import { createCategoriesRepo } from './categories';
import { createEventsRepo } from './events';
import { createHabitLogsRepo, createHabitsRepo } from './habits';
import { createPreferencesRepo } from './preferences';
import { createProfilesRepo } from './profiles';
import { createDeadlinesRepo, createReflectionsRepo } from './planner';
import {
  createAttachmentsRepo,
  createIdeasRepo,
  createJournalRepo,
  createMilestonesRepo,
  createNotesRepo,
  createProjectsRepo,
  createTagsRepo,
} from './studio';
import { createSubtasksRepo, createTasksRepo } from './tasks';

export type { RepoContext } from './base';
export type { Category, CategoryScope } from './categories';
export type { Habit, HabitLog, HabitPause } from './habits';
export type { Preferences } from './preferences';
export type { Profile } from './profiles';
export type { Subtask, Task } from './tasks';
export type { EditScope, EventException, EventRow } from './events';
export type { Deadline, Reflection } from './planner';
export type {
  Attachment,
  ConvertTarget,
  Idea,
  JournalEntry,
  Milestone,
  Note,
  NoteSort,
  Project,
  Tag,
} from './studio';

/** All repositories bound to one database and user. UI code only talks to these. */
export function createRepositories(ctx: RepoContext) {
  return {
    profiles: createProfilesRepo(ctx),
    preferences: createPreferencesRepo(ctx),
    categories: createCategoriesRepo(ctx),
    tasks: createTasksRepo(ctx),
    subtasks: createSubtasksRepo(ctx),
    events: createEventsRepo(ctx),
    reflections: createReflectionsRepo(ctx),
    deadlines: createDeadlinesRepo(ctx),
    tags: createTagsRepo(ctx),
    projects: createProjectsRepo(ctx),
    milestones: createMilestonesRepo(ctx),
    notes: createNotesRepo(ctx),
    journal: createJournalRepo(ctx),
    ideas: createIdeasRepo(ctx),
    attachments: createAttachmentsRepo(ctx),
    habits: createHabitsRepo(ctx),
    habitLogs: createHabitLogsRepo(ctx),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
