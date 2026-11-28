/**
 * Project progress (SPEC §5.9): `tasks` → completed ÷ non-cancelled tasks; `milestones` →
 * completed ÷ total milestones. Null when there is nothing to count, so the UI says "No tasks yet"
 * instead of 0%.
 */
export type ProgressMethod = 'tasks' | 'milestones';

export type Progress = { done: number; total: number; ratio: number };

export function projectProgress(
  method: ProgressMethod,
  tasks: readonly { status: 'todo' | 'in_progress' | 'completed' | 'cancelled' }[],
  milestones: readonly { completedAt: string | null }[],
): Progress | null {
  let done = 0;
  let total = 0;
  if (method === 'tasks') {
    for (const t of tasks) {
      if (t.status === 'cancelled') continue;
      total++;
      if (t.status === 'completed') done++;
    }
  } else {
    total = milestones.length;
    done = milestones.filter((m) => m.completedAt !== null).length;
  }
  return total === 0 ? null : { done, total, ratio: done / total };
}

export const PROJECT_STATUS_ORDER = [
  'planned',
  'in_progress',
  'on_hold',
  'completed',
  'archived',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUS_ORDER)[number];

/** Kanban columns for project tasks (SPEC §12.1). Cancelled tasks are left out of the board. */
export const KANBAN_COLUMNS = ['todo', 'in_progress', 'completed'] as const;
export type KanbanColumn = (typeof KANBAN_COLUMNS)[number];

export function groupByStatus<T extends { status: string; sortOrder: number }>(
  tasks: readonly T[],
): Record<KanbanColumn, T[]> {
  const out: Record<KanbanColumn, T[]> = { todo: [], in_progress: [], completed: [] };
  for (const t of tasks) {
    if ((KANBAN_COLUMNS as readonly string[]).includes(t.status)) {
      out[t.status as KanbanColumn].push(t);
    }
  }
  for (const key of KANBAN_COLUMNS) out[key].sort((a, b) => a.sortOrder - b.sortOrder);
  return out;
}

/** Default project categories (SPEC §12.1), created on first use of the project form. */
export const DEFAULT_PROJECT_CATEGORIES = [
  'university',
  'graphicDesign',
  'fashion',
  'music',
  'acting',
  'contentCreation',
  'personal',
  'other',
] as const;

/** Idea types (SPEC §12.4). */
export const IDEA_TYPES = ['design', 'fashion', 'music', 'acting', 'content', 'personal'] as const;
export type IdeaType = (typeof IDEA_TYPES)[number];
