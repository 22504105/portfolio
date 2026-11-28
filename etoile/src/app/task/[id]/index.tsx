import { useLocalSearchParams } from 'expo-router';

import { TaskDetailsScreen } from '@/features/tasks/TaskDetailsScreen';

export default function TaskRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TaskDetailsScreen id={id} />;
}
