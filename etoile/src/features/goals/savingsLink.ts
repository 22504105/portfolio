import type { Goal, Repositories } from '@/db/repositories';
import { savingsProgress } from '@/domain/finance';

/** Progress ratio of the savings goal linked to `goal` (SPEC §13.1), or undefined if none. */
export function linkedSavingsRatio(repos: Repositories, goal: Goal): number | undefined {
  if (!goal.savingsGoalId) return undefined;
  const savings = repos.savings.get(goal.savingsGoalId);
  if (!savings) return undefined;
  return savingsProgress(savings.targetMinor, repos.savings.entries(savings.id)).ratio;
}
