import { addDays, type Day } from '@/domain/dates';
import { addMinutesIso, localToIso } from '@/domain/time';
import type { TaskInput, TaskFormValues } from '@/validation';

export function defaultTaskForm(
  params: { date?: string },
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
    sortOrder,
  };
}
