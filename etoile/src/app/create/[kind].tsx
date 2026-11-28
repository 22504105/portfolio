import { Redirect, useLocalSearchParams } from 'expo-router';

import { HabitForm } from '@/features/habits/HabitForm';
import { CreateScreen } from '@/features/quick-create/CreateScreen';
import { isQuickCreateKind } from '@/features/quick-create/items';
import { TaskForm } from '@/features/tasks/TaskForm';

export default function CreateRoute() {
  const { kind, date, name } = useLocalSearchParams<{
    kind: string;
    date?: string;
    name?: string;
  }>();
  if (!isQuickCreateKind(kind)) return <Redirect href="/" />;
  // Task and Habit work from Phase 1c; the other items stay "In development" until their phase.
  if (kind === 'task') return <TaskForm params={{ date }} />;
  if (kind === 'habit') return <HabitForm params={{ name }} />;
  return <CreateScreen kind={kind} />;
}
