import { Redirect, useLocalSearchParams } from 'expo-router';

import { EventForm } from '@/features/events/EventForm';
import { TransactionForm } from '@/features/finance/TransactionForm';
import { GoalForm } from '@/features/goals/GoalForm';
import { HabitForm } from '@/features/habits/HabitForm';
import { CreateScreen } from '@/features/quick-create/CreateScreen';
import { isQuickCreateKind } from '@/features/quick-create/items';
import { ProjectForm } from '@/features/projects/ProjectForm';
import { CreateAndOpen, IdeaForm } from '@/features/studio/QuickCreate';
import { TaskForm } from '@/features/tasks/TaskForm';

export default function CreateRoute() {
  const { kind, date, name, time, projectId } = useLocalSearchParams<{
    kind: string;
    date?: string;
    name?: string;
    time?: string;
    projectId?: string;
  }>();
  if (!isQuickCreateKind(kind)) return <Redirect href="/" />;
  // Task and Habit work from Phase 1c, Event from Phase 2, Studio items from Phase 3; the rest stay "In development".
  if (kind === 'task') return <TaskForm params={{ date, projectId }} />;
  if (kind === 'habit') return <HabitForm params={{ name }} />;
  // Events work from Phase 2.
  if (kind === 'event') return <EventForm mode="create" date={date} time={time} />;
  // Studio items work from Phase 3.
  if (kind === 'project') return <ProjectForm />;
  if (kind === 'note' || kind === 'journal') return <CreateAndOpen kind={kind} />;
  if (kind === 'idea') return <IdeaForm />;
  // Goals work from Phase 4.
  if (kind === 'goal') return <GoalForm />;
  // Finance works from Phase 5.
  if (kind === 'expense' || kind === 'income') return <TransactionForm kind={kind} />;
  return <CreateScreen kind={kind} />;
}
