import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, View } from 'react-native';

import { Chip, DateField, SegmentedControl, Text, TextField, useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Habit } from '@/db/repositories';
import { usePreferences } from '@/db/hooks';
import { useCategories } from '@/db/live';
import { localDay } from '@/domain/dates';
import { hasWeekday, toggleWeekday, weekdayOrder } from '@/domain/weekdays';
import { ReminderTimeField } from '@/features/notifications/ReminderField';
import { FormRow, FormShell } from '@/features/quick-create/FormShell';
import { weekdayName } from '@/features/calendar/dateFormat';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { habitFormSchema, type HabitFormValues } from '@/validation';

import { HABIT_COLOURS, HABIT_ICON_KEYS, HABIT_ICONS } from './appearance';
import { defaultHabitForm, habitFormToInput, habitToForm } from './habitValues';

const fromDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const weekdayLetter = (day: number, style: 'narrow' | 'long') => weekdayName(day, style);

/**
 * Quick-create habit (SPEC §13.2, approved design 20-create-habit): name, icon, colour, category,
 * tracking type with target, frequency, start date and an optional daily reminder (SPEC §16).
 */
export function HabitForm({ params = {}, habit }: { params?: { name?: string }; habit?: Habit }) {
  'use no memo'; // react-hook-form keeps mutable state; opt out of the React Compiler here.
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const categories = useCategories('habit') ?? [];
  const weekStart = preferences?.weekStart ?? 1;

  const { control, handleSubmit, formState } = useForm<HabitFormValues>({
    resolver: zodResolver(habitFormSchema),
    defaultValues: habit ? habitToForm(habit) : defaultHabitForm(params, localDay(new Date())),
  });
  const trackingType = useWatch({ control, name: 'trackingType' });
  const frequencyType = useWatch({ control, name: 'frequencyType' });
  const errors = formState.errors;

  const save = handleSubmit((values) => {
    try {
      if (habit) repos.habits.update(habit.id, habitFormToInput(values));
      else repos.habits.create(habitFormToInput(values));
    } catch (error) {
      console.error('[habit] save failed', error);
      toast({ message: t('forms.saveError') });
      return;
    }
    toast({ message: t(habit ? 'progress.habitUpdated' : 'forms.habit.saved') });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  });

  return (
    <FormShell
      title={t(habit ? 'progress.editHabit' : 'forms.habit.title')}
      saveLabel={t(habit ? 'forms.save' : 'forms.create')}
      onSave={save}
      saving={formState.isSubmitting}
      testID="habit-form">
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextField
            label={t('forms.habit.name')}
            placeholder={t('forms.habit.namePlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={errors.name ? t('forms.required') : undefined}
            autoFocus={!params.name && !habit}
            maxLength={120}
            testID="habit-name"
          />
        )}
      />

      <FormRow label={t('forms.habit.icon')} stacked>
        <Controller
          control={control}
          name="icon"
          render={({ field }) => (
            <View style={styles.swatches} accessibilityRole="radiogroup">
              {HABIT_ICON_KEYS.map((key) => {
                const Icon = HABIT_ICONS[key];
                const selected = field.value === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => field.onChange(selected ? null : key)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={t(`forms.habit.icons.${key}`)}
                    testID={`habit-icon-${key}`}
                    style={[styles.iconChoice, selected && styles.iconSelected]}>
                    <Icon
                      size={theme.iconSize.md}
                      color={selected ? theme.colors.primary : theme.colors.text}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        />
      </FormRow>

      <FormRow label={t('forms.habit.colour')} stacked>
        <Controller
          control={control}
          name="color"
          render={({ field }) => (
            <View style={styles.swatches} accessibilityRole="radiogroup">
              {HABIT_COLOURS.map((key) => {
                const selected = field.value === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => field.onChange(key)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={t(`forms.habit.colours.${key}`)}
                    testID={`habit-colour-${key}`}
                    style={[styles.colourRing, selected && styles.colourRingSelected]}>
                    <View style={[styles.colour, { backgroundColor: theme.colors[key] }]}>
                      {selected ? (
                        <Check
                          size={theme.iconSize.sm}
                          color={
                            key === 'text' || key === 'primary'
                              ? theme.colors.bg
                              : theme.colors.text
                          }
                          strokeWidth={2.5}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        />
      </FormRow>

      {categories.length ? (
        <FormRow label={t('forms.habit.category')} stacked>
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
                    testID={`habit-category-${c.id}`}
                  />
                ))}
              </View>
            )}
          />
        </FormRow>
      ) : null}

      <FormRow label={t('forms.habit.tracking')} stacked>
        <Controller
          control={control}
          name="trackingType"
          render={({ field }) => (
            <SegmentedControl
              segments={[
                { value: 'done', label: t('forms.habit.done') },
                { value: 'count', label: t('forms.habit.count') },
                { value: 'duration', label: t('forms.habit.duration') },
              ]}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel={t('forms.habit.tracking')}
              testID="habit-tracking"
            />
          )}
        />
        {trackingType !== 'done' ? (
          <View style={styles.targetRow}>
            <View style={styles.flex}>
              <Controller
                control={control}
                name="target"
                render={({ field }) => (
                  <TextField
                    label={
                      trackingType === 'duration'
                        ? t('forms.habit.targetMinutes')
                        : t('forms.habit.targetCount')
                    }
                    value={field.value}
                    onChangeText={(v) => field.onChange(v.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    maxLength={6}
                    error={errors.target ? t('forms.habit.targetRequired') : undefined}
                    testID="habit-target"
                  />
                )}
              />
            </View>
            {trackingType === 'count' ? (
              <View style={styles.flex}>
                <Controller
                  control={control}
                  name="unit"
                  render={({ field }) => (
                    <TextField
                      label={t('forms.habit.unit')}
                      placeholder={t('forms.habit.unitPlaceholder')}
                      value={field.value}
                      onChangeText={field.onChange}
                      maxLength={20}
                      testID="habit-unit"
                    />
                  )}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </FormRow>

      <FormRow label={t('forms.habit.frequency')} stacked>
        <Controller
          control={control}
          name="frequencyType"
          render={({ field }) => (
            <SegmentedControl
              segments={[
                { value: 'daily', label: t('forms.habit.daily') },
                { value: 'weekdays', label: t('forms.habit.weekdays') },
                { value: 'times_per_week', label: t('forms.habit.timesPerWeek') },
              ]}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel={t('forms.habit.frequency')}
              testID="habit-frequency"
            />
          )}
        />
        {frequencyType === 'weekdays' ? (
          <Controller
            control={control}
            name="weekdays"
            render={({ field }) => (
              <View style={styles.weekdays}>
                {weekdayOrder(weekStart).map((day) => {
                  const selected = hasWeekday(field.value, day);
                  return (
                    <Pressable
                      key={day}
                      onPress={() => field.onChange(toggleWeekday(field.value, day))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={weekdayLetter(day, 'long')}
                      testID={`habit-weekday-${day}`}
                      style={[styles.weekday, selected && styles.weekdaySelected]}>
                      <Text variant="label" color={selected ? 'onPrimary' : 'text'}>
                        {weekdayLetter(day, 'narrow')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          />
        ) : null}
        {frequencyType === 'weekdays' && errors.weekdays ? (
          <Text variant="caption" color="error">
            {t('forms.habit.pickWeekday')}
          </Text>
        ) : null}
        {frequencyType === 'times_per_week' ? (
          <Controller
            control={control}
            name="timesPerWeek"
            render={({ field }) => (
              <View style={styles.chips}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Chip
                    key={n}
                    label={t('count.timesPerWeek', { count: n })}
                    selected={field.value === n}
                    onPress={() => field.onChange(n)}
                    testID={`habit-times-${n}`}
                  />
                ))}
              </View>
            )}
          />
        ) : null}
      </FormRow>

      <Controller
        control={control}
        name="startDate"
        render={({ field }) => (
          <DateField
            label={t('forms.habit.startDate')}
            value={fromDay(field.value)}
            onChange={(d) => field.onChange(localDay(d))}
            testID="habit-start-date"
          />
        )}
      />
      <Controller
        control={control}
        name="reminderTime"
        render={({ field }) => (
          <ReminderTimeField
            value={field.value}
            onChange={field.onChange}
            testID="habit-reminder"
          />
        )}
      />
    </FormShell>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  iconChoice: {
    width: t.touchTarget - 4,
    height: t.touchTarget - 4,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSelected: { borderColor: t.colors.primary, borderWidth: 2 },
  colourRing: {
    width: t.touchTarget - 4,
    height: t.touchTarget - 4,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colourRingSelected: { borderColor: t.colors.primary },
  colour: {
    width: 32,
    height: 32,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetRow: { flexDirection: 'row', gap: t.spacing.md, marginTop: t.spacing.xs },
  flex: { flex: 1 },
  weekdays: { flexDirection: 'row', justifyContent: 'space-between' },
  weekday: {
    width: 40,
    height: 40,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdaySelected: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
}));
