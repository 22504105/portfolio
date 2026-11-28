import { addDays, type Day } from '@/domain/dates';
import { addMinutesIso, isoToHhmm, localToIso } from '@/domain/time';
import type { TaskInput, TaskFormValues } from '@/validation';

export function defaultTaskForm(
  params: { date?: string; projectId?: string },
  defaultPriority: TaskFormValues['priority'],
): TaskFormValues {
  return {
    title: '',
    dateMode: params.date === 'inbox' ? 'inbox' : 'today',
    pickedDate: null,
    time: null,
    durationMinutes: null,
    priority: defaultPriority,
    categoryId: null,
    description: '',
    rrule: null,
    projectId: params.projectId ?? null,
  };
}

/** Form values for editing an existing task. */
export function taskToForm(
  task: {
    title: string;
    date: Day | null;
    startAt: string | null;
    durationMinutes: number | null;
    priority: TaskFormValues['priority'];
    categoryId: string | null;
    description: string | null;
    rrule: string | null;
    projectId: string | null;
  },
  today: Day,
): TaskFormValues {
  const dateMode: TaskFormValues['dateMode'] =
    task.date === null
      ? 'inbox'
      : task.date === today
        ? 'today'
        : task.date === addDays(today, 1)
          ? 'tomorrow'
          : 'pick';
  return {
    title: task.title,
    dateMode,
    pickedDate: dateMode === 'pick' ? task.date : null,
    time: task.startAt ? isoToHhmm(task.startAt) : null,
    durationMinutes: task.durationMinutes,
    priority: task.priority,
    categoryId: task.categoryId,
    description: task.description ?? '',
    rrule: task.rrule,
    projectId: task.projectId,
  };
}

/** The task's day for the chosen date mode; null = Inbox. */
export function taskFormDay(values: TaskFormValues, today: Day): Day | null {
  switch (values.dateMode) {
    case 'today':
      return today;
    case 'tomorrow':
      return addDays(today, 1);
    case 'pick':
      return values.pickedDate;
    default:
      return null;
  }
}

/**
 * Form values → repository input. A time makes the task timed (Schedule on Today); a duration
 * with a time sets the end. Without a time the duration is kept as an estimate.
 */
export function taskFormToInput(values: TaskFormValues, today: Day, sortOrder: number): TaskInput {
  const date = taskFormDay(values, today);
  const startAt = date && values.time ? localToIso(date, values.time) : null;
  const endAt =
    startAt && values.durationMinutes ? addMinutesIso(startAt, values.durationMinutes) : null;
  const description = values.description.trim();
  return {
    title: values.title.trim(),
    description: description || null,
    priority: values.priority,
    date,
    startAt,
    endAt,
    durationMinutes: values.durationMinutes,
    categoryId: values.categoryId,
    rrule: date ? values.rrule : null,
    projectId: values.projectId,
    sortOrder,
  };
}
