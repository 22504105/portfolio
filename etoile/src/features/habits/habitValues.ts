import type { Day } from '@/domain/dates';
import { WORKDAYS_MASK } from '@/domain/weekdays';
import type { HabitFormValues, HabitInput } from '@/validation';

export function defaultHabitForm(params: { name?: string }, today: Day): HabitFormValues {
  return {
    name: params.name?.slice(0, 120) ?? '',
    icon: null,
    color: 'sage',
    categoryId: null,
    trackingType: 'done',
    target: '',
    unit: '',
    frequencyType: 'daily',
    weekdays: WORKDAYS_MASK,
    timesPerWeek: 3,
    startDate: today,
  };
}

/**
 * Form values → repository input. Fields that do not apply to the chosen tracking type or
 * frequency are stored as null, so a hidden value never changes how the habit is counted.
 */
export function habitFormToInput(values: HabitFormValues): HabitInput {
  const quantity = values.trackingType !== 'done';
  return {
    name: values.name.trim(),
    icon: values.icon,
    color: values.color,
    categoryId: values.categoryId,
    trackingType: values.trackingType,
    targetQuantity: quantity ? Number(values.target.trim()) : null,
    unit: values.trackingType === 'count' ? values.unit.trim() || null : null,
    frequencyType: values.frequencyType,
    weekdays: values.frequencyType === 'weekdays' ? values.weekdays : null,
    timesPerWeek: values.frequencyType === 'times_per_week' ? values.timesPerWeek : null,
    reminderTime: null, // reminders are hidden until Phase 7 (SPEC §16)
    startDate: values.startDate,
  };
}
