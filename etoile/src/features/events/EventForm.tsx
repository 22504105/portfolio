import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';

import { Chip, DateField, Switch, Text, TextField, TimeField, useToast } from '@/components/ui';
import { deviceTimeZone } from '@/config/timezone';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import { useCategories } from '@/db/live';
import type { EditScope, EventRow } from '@/db/repositories';
import { localDay } from '@/domain/dates';
import { formatClock } from '@/domain/time';
import { ReminderSelect } from '@/features/notifications/ReminderField';
import { FormRow, FormShell } from '@/features/quick-create/FormShell';
import { RecurrencePicker } from '@/features/recurrence/RecurrencePicker';
import { currentLocale, t } from '@/i18n';
import { makeStyles } from '@/theme';
import { eventFormSchema, type EventFormValues } from '@/validation';

import { defaultEventForm, eventFormToInput, eventTimes, eventToForm } from './eventValues';
import { ScopeSheet } from './ScopeSheet';

const fromDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const toHhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const fromHhmm = (hhmm: string) => {
  const d = new Date();
  d.setHours(Number(hhmm.slice(0, 2)), Number(hhmm.slice(3)), 0, 0);
  return d;
};

export type EventFormProps =
  | { mode: 'create'; date?: string; time?: string }
  | {
      mode: 'edit';
      event: EventRow;
      occurrence: { originalStartAt: string; startAt: string; endAt: string };
    };

/**
 * Create / edit an event (SPEC §11.2, approved design 07-create-event): title, all-day, start and
 * end, category, location, description, repeat. Editing a recurring event asks which occurrences
 * the change applies to. Reminders stay hidden until Phase 7 (SPEC §16).
 */
export function EventForm(props: EventFormProps) {
  'use no memo'; // react-hook-form keeps mutable state; opt out of the React Compiler here.
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const categories = useCategories('event') ?? [];
  const timeZone = props.mode === 'edit' ? props.event.timezone : deviceTimeZone();
  const timeFormat = (preferences?.timeFormat ?? '24h') as '24h' | '12h';
  const weekStart = preferences?.weekStart ?? 1;
  const [scopeOpen, setScopeOpen] = useState(false);
  const [pending, setPending] = useState<EventFormValues | null>(null);
  // One reminder per event (series); new events start with the default reminder (SPEC §16, §18).
  const [reminder, setReminder] = useState<number | null>(() =>
    props.mode === 'edit'
      ? (repos.reminders.offsets('event', props.event.id)[0] ?? null)
      : (preferences?.defaultReminders[0] ?? null),
  );
  const saveReminder = (eventId: string, allDayEvent: boolean) =>
    repos.reminders.set('event', eventId, !allDayEvent && reminder !== null ? [reminder] : []);

  const { control, handleSubmit, setValue, formState, getValues } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues:
      props.mode === 'edit'
        ? eventToForm(props.event, props.occurrence, timeZone)
        : defaultEventForm(
            props,
            localDay(new Date()),
            new Date(),
            preferences?.defaultEventMinutes ?? 60,
          ),
  });
  const allDay = useWatch({ control, name: 'allDay' });
  const startDay = useWatch({ control, name: 'startDay' });
  const errors = formState.errors;
  const clock = (d: Date) => formatClock(toHhmm(d), timeFormat, currentLocale());

  const close = () => (router.canGoBack() ? router.back() : router.replace('/calendar'));

  const apply = (values: EventFormValues, scope: EditScope) => {
    if (props.mode !== 'edit') return;
    const times = eventTimes(values, timeZone);
    repos.events.editOccurrence(
      props.event.id,
      props.occurrence,
      {
        title: values.title.trim(),
        location: values.location.trim() || null,
        description: values.description.trim() || null,
        startAt: times.startAt,
        endAt: times.endAt,
        rrule: values.rrule,
        allDay: values.allDay,
        categoryId: values.categoryId,
      },
      scope,
    );
    saveReminder(props.event.id, values.allDay);
    toast({ message: t('events.saved') });
    close();
  };

  const save = handleSubmit((values) => {
    try {
      if (props.mode === 'create') {
        const created = repos.events.create(eventFormToInput(values, timeZone));
        saveReminder(created.id, values.allDay);
        toast({ message: t('events.created') });
        close();
        return;
      }
      if (!props.event.rrule) return apply(values, 'all');
      setPending(values);
      setScopeOpen(true);
    } catch (error) {
      console.error('[event] save failed', error);
      toast({ message: t('forms.saveError') });
    }
  });

  // Changing the rule or "all-day" cannot apply to one occurrence only.
  const seriesOnly =
    props.mode === 'edit' &&
    (getValues('rrule') !== props.event.rrule || getValues('allDay') !== props.event.allDay);

  return (
    <FormShell
      title={t(props.mode === 'edit' ? 'events.editTitle' : 'events.newTitle')}
      saveLabel={t('forms.save')}
      onSave={save}
      testID="event-form">
      <Controller
        control={control}
        name="title"
        render={({ field }) => (
          <TextField
            label={t('forms.task.titleLabel')}
            placeholder={t('events.titlePlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            error={errors.title ? t('forms.required') : undefined}
            autoFocus={props.mode === 'create'}
            maxLength={500}
            testID="event-title"
          />
        )}
      />
      <Controller
        control={control}
        name="allDay"
        render={({ field }) => (
          <Switch
            label={t('events.allDay')}
            value={field.value}
            onValueChange={field.onChange}
            testID="event-all-day"
          />
        )}
      />
      <Controller
        control={control}
        name="startDay"
        render={({ field }) => (
          <DateField
            label={t('events.start')}
            value={fromDay(field.value)}
            onChange={(d) => {
              const day = localDay(d);
              field.onChange(day);
              if (getValues('endDay') < day) setValue('endDay', day);
            }}
            testID="event-start-day"
          />
        )}
      />
      {!allDay ? (
        <Controller
          control={control}
          name="startTime"
          render={({ field }) => (
            <TimeField
              label={t('events.startTime')}
              value={fromHhmm(field.value)}
              onChange={(d) => field.onChange(toHhmm(d))}
              format={clock}
              testID="event-start-time"
            />
          )}
        />
      ) : null}
      <Controller
        control={control}
        name="endDay"
        render={({ field }) => (
          <DateField
            label={t('events.end')}
            value={fromDay(field.value)}
            onChange={(d) => field.onChange(localDay(d))}
            testID="event-end-day"
          />
        )}
      />
      {!allDay ? (
        <Controller
          control={control}
          name="endTime"
          render={({ field }) => (
            <TimeField
              label={t('events.endTime')}
              value={fromHhmm(field.value)}
              onChange={(d) => field.onChange(toHhmm(d))}
              format={clock}
              testID="event-end-time"
            />
          )}
        />
      ) : null}
      {errors.endTime ? (
        <Text variant="caption" color="error">
          {t('events.endBeforeStart')}
        </Text>
      ) : null}
      {!allDay ? (
        <ReminderSelect value={reminder} onChange={setReminder} testID="event-reminder" />
      ) : null}

      {categories.length ? (
        <FormRow label={t('forms.task.category')} stacked>
          <Controller
            control={control}
            name="categoryId"
            render={({ field }) => (
              <View style={styles.chips}>
                {categories.map((c) => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    selected={field.value === c.id}
                    onPress={() => field.onChange(field.value === c.id ? null : c.id)}
                  />
                ))}
              </View>
            )}
          />
        </FormRow>
      ) : null}

      <Controller
        control={control}
        name="location"
        render={({ field }) => (
          <TextField
            label={t('events.location')}
            value={field.value}
            onChangeText={field.onChange}
            maxLength={500}
            testID="event-location"
          />
        )}
      />
      <Controller
        control={control}
        name="rrule"
        render={({ field }) => (
          <RecurrencePicker
            value={field.value}
            onChange={field.onChange}
            startDay={startDay}
            weekStart={weekStart}
            testID="event-repeat"
          />
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextField
            label={t('forms.task.description')}
            placeholder={t('forms.task.descriptionPlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            multiline
            maxLength={20_000}
            testID="event-description"
          />
        )}
      />

      <ScopeSheet
        open={scopeOpen}
        mode="edit"
        scopes={seriesOnly ? ['following', 'all'] : ['this', 'following', 'all']}
        onClose={() => setScopeOpen(false)}
        onChoose={(scope) => {
          setScopeOpen(false);
          if (pending) apply(pending, scope);
        }}
      />
    </FormShell>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
}));
