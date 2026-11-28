/**
 * Goal progress (SPEC §5.9): `manual` → the stored percentage; `numeric` → clamp(current ÷ target,
 * 0..1); `milestones` → completed ÷ total. A goal linked to a savings goal takes that progress
 * instead (Phase 5 passes it). Null when there is nothing meaningful to show (no target, no
 * milestones), never a fake 0%.
 */
export type GoalSpec = {
  progressMethod: 'manual' | 'numeric' | 'milestones';
  manualPercent: number | null;
  currentValue: number | null;
  targetValue: number | null;
  savingsGoalId?: string | null;
};

export function goalProgress(
  goal: GoalSpec,
  milestones: readonly { completedAt: string | null }[],
  savingsRatio?: number | null,
): number | null {
  if (goal.savingsGoalId && savingsRatio !== undefined && savingsRatio !== null) {
    return clamp01(savingsRatio);
  }
  switch (goal.progressMethod) {
    case 'manual':
      return goal.manualPercent === null ? null : clamp01(goal.manualPercent / 100);
    case 'numeric':
      if (!goal.targetValue || goal.targetValue <= 0) return null;
      return clamp01((goal.currentValue ?? 0) / goal.targetValue);
    case 'milestones':
      return milestones.length === 0
        ? null
        : milestones.filter((m) => m.completedAt !== null).length / milestones.length;
  }
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

export const GOAL_CATEGORY_KEYS = [
  'personal',
  'professional',
  'academic',
  'creative',
  'financial',
  'wellness',
] as const;
