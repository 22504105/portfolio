import { Redirect, useLocalSearchParams } from 'expo-router';

import { useRepoQuery } from '@/db/useRepoQuery';
import { GoalForm } from '@/features/goals/GoalForm';

export default function GoalEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goal = useRepoQuery([], (repos) => repos.goals.get(id), [id]);
  if (!goal) return <Redirect href="/progress" />;
  return <GoalForm goal={goal} />;
}
