import { Redirect, useLocalSearchParams } from 'expo-router';

import { useRepoQuery } from '@/db/useRepoQuery';
import { HabitForm } from '@/features/habits/HabitForm';

export default function HabitEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const habit = useRepoQuery([], (repos) => repos.habits.get(id), [id]);
  if (!habit) return <Redirect href="/progress" />;
  return <HabitForm habit={habit} />;
}
