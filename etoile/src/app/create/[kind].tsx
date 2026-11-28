import { Redirect, useLocalSearchParams } from 'expo-router';

import { EventForm } from '@/features/events/EventForm';
import { HabitForm } from '@/features/habits/HabitForm';
import { CreateScreen } from '@/features/quick-create/CreateScreen';
import { isQuickCreateKind } from '@/features/quick-create/items';
import { TaskForm } from '@/features/tasks/TaskForm';

export default function CreateRoute() {
  const { kind, date, name, time } = useLocalSearchParams<{
    kind: string;
    date?: string;
    name?: string;
    time?: string;
  }>();
  if (!isQuickCreateKind(kind)) return <Redirect href="/" />;
  // Task and Habit work from Phase 1c, Event from Phase 2; the rest stay "In development".
  if (kind === 'task') return <TaskForm params={{ date }} />;
  if (kind === 'habit') return <HabitForm params={{ name }} />;
  // Events work from Phase 2.
  if (kind === 'event') return <EventForm mode="create" date={date} time={time} />;
  return <CreateScreen kind={kind} />;
}
