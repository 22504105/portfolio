import { addDays, type Day } from '@/domain/dates';
import { fromWall, toWall } from '@/domain/recurrence';
import { minutesToHhmm } from '@/domain/time';
import type { EventFormValues, EventInput } from '@/validation';

const hhmmOf = (wall: { hour: number; minute: number }) =>
  minutesToHhmm(wall.hour * 60 + wall.minute);

/** New event at `date` / `time` (slot tap) or the next full hour today, lasting `minutes`. */
export function defaultEventForm(
  params: { date?: string; time?: string },
  today: Day,
  now: Date,
  minutes: number,
): EventFormValues {
  const startDay = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : today;
  const startMinutes =
    params.time && /^\d{2}:\d{2}$/.test(params.time)
      ? Number(params.time.slice(0, 2)) * 60 + Number(params.time.slice(3))
      : Math.min(23 * 60, (now.getHours() + 1) * 60);
  const endTotal = startMinutes + minutes;
  const endDay = endTotal >= 24 * 60 ? addDays(startDay, 1) : startDay;
  return {
    title: '',
    allDay: false,
    startDay,
    startTime: minutesToHhmm(startMinutes),
    endDay,
    endTime: minutesToHhmm(endTotal % (24 * 60)),
    location: '',
    description: '',
    categoryId: null,
    rrule: null,
  };
}

/** Form values for editing an occurrence (shown in `timeZone`). */
export function eventToForm(
  event: {
    title: string;
    allDay: boolean;
    location: string | null;
    description: string | null;
    categoryId: string | null;
    rrule: string | null;
  },
  occurrence: { startAt: string; endAt: string },
  timeZone: string,
): EventFormValues {
  if (event.allDay) {
    const startDay = occurrence.startAt.slice(0, 10);
    const endExclusive = occurrence.endAt.slice(0, 10);
    return {
      title: event.title,
      allDay: true,
      startDay,
      startTime: '09:00',
      endDay: endExclusive > startDay ? addDays(endExclusive, -1) : startDay,
      endTime: '10:00',
      location: event.location ?? '',
      description: event.description ?? '',
      categoryId: event.categoryId,
      rrule: event.rrule,
    };
  }
  const start = toWall(occurrence.startAt, timeZone);
  const end = toWall(occurrence.endAt, timeZone);
  return {
    title: event.title,
    allDay: false,
    startDay: start.day,
    startTime: hhmmOf(start),
    endDay: end.day,
    endTime: hhmmOf(end),
    location: event.location ?? '',
    description: event.description ?? '',
    categoryId: event.categoryId,
    rrule: event.rrule,
  };
}

/**
 * Form values → points in time. Timed events are converted from wall time in the event's zone;
 * all-day events are stored as UTC midnights with an exclusive end (SPEC §5.5: date-only).
 */
export function eventTimes(
  values: EventFormValues,
  timeZone: string,
): { startAt: string; endAt: string } {
  if (values.allDay) {
    return {
      startAt: `${values.startDay}T00:00:00.000Z`,
      endAt: `${addDays(values.endDay, 1)}T00:00:00.000Z`,
    };
  }
  const wall = (day: Day, time: string) => ({
    day,
    hour: Number(time.slice(0, 2)),
    minute: Number(time.slice(3)),
  });
  return {
    startAt: new Date(fromWall(wall(values.startDay, values.startTime), timeZone)).toISOString(),
    endAt: new Date(fromWall(wall(values.endDay, values.endTime), timeZone)).toISOString(),
  };
}

export function eventFormToInput(values: EventFormValues, timeZone: string): EventInput {
  return {
    title: values.title.trim(),
    allDay: values.allDay,
    ...eventTimes(values, timeZone),
    timezone: timeZone,
    location: values.location.trim() || null,
    description: values.description.trim() || null,
    categoryId: values.categoryId,
    rrule: values.rrule,
  };
}
