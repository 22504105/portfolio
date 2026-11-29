import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';

import {
  Button,
  Chip,
  DateField,
  SegmentedControl,
  Select,
  Text,
  TextField,
  TimeField,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import { useCategories } from '@/db/live';
import { useRepoQuery } from '@/db/useRepoQuery';
import type { Task } from '@/db/repositories';
import { RecurrencePicker } from '@/features/recurrence/RecurrencePicker';
import { PRIORITIES } from '@/db/schema/planner';
import { localDay } from '@/domain/dates';
import { formatClock } from '@/domain/time';
import { nextSortOrder } from '@/domain/today';
import { ReminderSelect } from '@/features/notifications/ReminderField';
import { FormRow, FormShell } from '@/features/quick-create/FormShell';
import { currentLocale, t } from '@/i18n';
import { makeStyles } from '@/theme';
import { taskFormSchema, type TaskFormValues } from '@/validation';

import { defaultTaskForm, taskFormDay, taskFormToInput, taskToForm } from './taskValues';

const DURATIONS = ['15', '30', '45', '60', '90', '120'] as const;

const toDay = (d: Date) => localDay(d);
const fromDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const toHhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const fromHhmm = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};

/**
 * Create / edit a task (SPEC §11.3, approved design 07-create-task): title, date (Today / Tomorrow /
 * Pick date / Inbox), optional time, duration, priority, repeat; "More options" adds category and
 * description. Subtasks are edited on the task's details screen; the project link arrives with
 * Phase 3 and reminders with Phase 7 (SPEC §16) — nothing is shown before it works.
 */
export function TaskForm({
  params,
  task,
}: {
  params: { date?: string; projectId?: string };
  task?: Task;
}) {
  'use no memo'; // react-hook-form keeps mutable state; opt out of the React Compiler here.
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const categories = useCategories('task') ?? [];
  const projects = useRepoQuery(['projects'], (r) => r.projects.list(), []);
  const [more, setMore] = useState(!!params.projectId);
  // Reminders need a time (SPEC §16); new timed tasks start with the default reminder.
  const [reminder, setReminder] = useState<number | null>(() =>
    task
      ? (repos.reminders.offsets('task', task.id)[0] ?? null)
      : (preferences?.defaultReminders[0] ?? null),
  );
  const timeFormat = (preferences?.timeFormat ?? '24h') as '24h' | '12h';

  const { control, handleSubmit, setValue, formState } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: task
      ? taskToForm(task, localDay(new Date()))
      : defaultTaskForm(
          params,
          (preferences?.defaultTaskPriority ?? 'medium') as TaskFormValues['priority'],
        ),
  });
  const dateMode = useWatch({ control, name: 'dateMode' });
  const pickedDate = useWatch({ control, name: 'pickedDate' });
  const time = useWatch({ control, name: 'time' });
  const errors = formState.errors;

  const save = handleSubmit((values) => {
    const today = localDay(new Date());
    const day = taskFormDay(values, today);
    try {
      if (task) {
        // Keep the manual position unless the task moves to another day.
        const sortOrder =
          day === task.date
            ? task.sortOrder
            : nextSortOrder(day ? repos.tasks.listForDay(day) : repos.tasks.listInbox());
        repos.tasks.update(task.id, taskFormToInput(values, today, sortOrder));
        repos.reminders.set('task', task.id, values.time && reminder !== null ? [reminder] : []);
        toast({ message: t('tasks.saved') });
        if (router.canGoBack()) router.back();
        return;
      }
      const siblings = day ? repos.tasks.listForDay(day) : repos.tasks.listInbox();
      const created = repos.tasks.create(taskFormToInput(values, today, nextSortOrder(siblings)));
      if (values.time && reminder !== null) repos.reminders.set('task', created.id, [reminder]);
    } catch (error) {
      console.error('[task] save failed', error);
      toast({ message: t('forms.saveError') });
      return;
    }
    toast({ message: day ? t('forms.task.saved') : t('forms.task.savedInbox') });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  });

  return (
    <FormShell
      title={task ? t('tasks.editTitle') : t('forms.task.title')}
      saveLabel={t('forms.save')}
      onSave={save}
      saving={formState.isSubmitting}
      testID="task-form">
      <Controller
        control={control}
        name="title"
        render={({ field }) => (
          <TextField
            label={t('forms.task.titleLabel')}
            placeholder={t('forms.task.titlePlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.title ? t('forms.required') : undefined}
            autoFocus
            maxLength={500}
            returnKeyType="done"
            testID="task-title"
          />
        )}
      />

      <FormRow label={t('forms.task.date')} stacked>
        <View style={styles.chips}>
          {(['today', 'tomorrow', 'pick', 'inbox'] as const).map((mode) => (
            <Chip
              key={mode}
              label={t(`forms.task.${mode === 'pick' ? 'pickDate' : mode}`)}
              selected={dateMode === mode}
              onPress={() => {
                setValue('dateMode', mode);
                if (mode === 'inbox') {
                  setValue('time', null);
                  setValue('rrule', null);
                }
              }}
              testID={`task-date-${mode}`}
            />
          ))}
        </View>
        {dateMode === 'pick' ? (
          <Controller
            control={control}
            name="pickedDate"
            render={({ field }) => (
              <DateField
                label={t('forms.task.pickDate')}
                value={field.value ? fromDay(field.value) : null}
                onChange={(d) => field.onChange(toDay(d))}
                testID="task-picked-date"
              />
            )}
          />
        ) : null}
        {errors.pickedDate ? (
          <Text variant="caption" color="error">
            {t('common.pickDate')}
          </Text>
        ) : null}
      </FormRow>

      {dateMode !== 'inbox' ? (
        <View style={styles.block}>
          <Controller
            control={control}
            name="time"
            render={({ field }) => (
              <TimeField
                label={t('forms.task.time')}
                value={field.value ? fromHhmm(field.value) : null}
                onChange={(d) => field.onChange(toHhmm(d))}
                format={(d) => formatClock(toHhmm(d), timeFormat, currentLocale())}
                testID="task-time"
              />
            )}
          />
          {time ? (
            <Button
              label={t('forms.task.removeTime')}
              variant="ghost"
              onPress={() => setValue('time', null)}
              style={styles.end}
              testID="task-time-remove"
            />
          ) : null}
          {errors.time ? (
            <Text variant="caption" color="error">
              {t('forms.task.timeNeedsDate')}
            </Text>
          ) : null}
        </View>
      ) : null}
      {time ? (
        <ReminderSelect value={reminder} onChange={setReminder} testID="task-reminder" />
      ) : null}

      <Controller
        control={control}
        name="durationMinutes"
        render={({ field }) => (
          <Select<'none' | (typeof DURATIONS)[number]>
            label={t('forms.task.duration')}
            value={field.value ? (String(field.value) as (typeof DURATIONS)[number]) : 'none'}
            onChange={(v) => field.onChange(v === 'none' ? null : Number(v))}
            options={[
              { value: 'none', label: t('forms.task.noDuration') },
              ...DURATIONS.map((d) => ({
                value: d,
                label: t('count.minutes', { count: Number(d) }),
              })),
            ]}
            testID="task-duration"
          />
        )}
      />

      <FormRow label={t('forms.task.priority')} stacked>
        <Controller
          control={control}
          name="priority"
          render={({ field }) => (
            <SegmentedControl
              segments={PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}`) }))}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel={t('forms.task.priority')}
              testID="task-priority"
            />
          )}
        />
      </FormRow>

      {dateMode !== 'inbox' ? (
        <Controller
          control={control}
          name="rrule"
          render={({ field }) => (
            <RecurrencePicker
              value={field.value}
              onChange={field.onChange}
              startDay={
                taskFormDay(
                  { ...defaultTaskForm({}, 'medium'), dateMode, pickedDate },
                  localDay(new Date()),
                ) ?? localDay(new Date())
              }
              weekStart={preferences?.weekStart ?? 1}
              forTask
              testID="task-repeat"
            />
          )}
        />
      ) : null}

      <Button
        label={more ? t('forms.fewerOptions') : t('forms.moreOptions')}
        variant="ghost"
        onPress={() => setMore((m) => !m)}
        style={styles.start}
        testID="task-more"
      />

      {more ? (
        <View style={styles.block}>
          {categories.length ? (
            <Controller
              control={control}
              name="categoryId"
              render={({ field }) => (
                <View style={styles.block}>
                  <Text variant="eyebrow" color="textSecondary">
                    {t('forms.task.category')}
                  </Text>
                  <View style={styles.chips}>
                    {categories.map((c) => (
                      <Chip
                        key={c.id}
                        label={c.name}
                        selected={field.value === c.id}
                        onPress={() => field.onChange(field.value === c.id ? null : c.id)}
                        testID={`task-category-${c.id}`}
                      />
                    ))}
                  </View>
                </View>
              )}
            />
          ) : null}
          {projects.length ? (
            <Controller
              control={control}
              name="projectId"
              render={({ field }) => (
                <Select<string>
                  label={t('studio.project')}
                  value={field.value ?? 'none'}
                  options={[
                    { value: 'none', label: t('studio.noProject') },
                    ...projects.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                  onChange={(v) => field.onChange(v === 'none' ? null : v)}
                  testID="task-project"
                />
              )}
            />
          ) : null}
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
                testID="task-description"
              />
            )}
          />
        </View>
      ) : null}
    </FormShell>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  block: { gap: t.spacing.xs, paddingVertical: t.spacing.xs },
  start: { alignSelf: 'flex-start', marginTop: t.spacing.xs },
  end: { alignSelf: 'flex-end' },
}));
