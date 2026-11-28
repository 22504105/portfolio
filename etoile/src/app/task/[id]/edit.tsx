import { Redirect, useLocalSearchParams } from 'expo-router';

import { useRepoQuery } from '@/db/useRepoQuery';
import { TaskForm } from '@/features/tasks/TaskForm';

export default function TaskEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Read once on open: the form owns its values while it is shown.
  const task = useRepoQuery([], (repos) => repos.tasks.get(id), [id]);
  if (!task) return <Redirect href="/" />;
  return <TaskForm params={{}} task={task} />;
}
