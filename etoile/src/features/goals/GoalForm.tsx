import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';
import { z } from 'zod';

import { Button, Chip, DateField, SegmentedControl, TextField, useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Goal } from '@/db/repositories';
import { localDay } from '@/domain/dates';
import { FormRow, FormShell } from '@/features/quick-create/FormShell';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';
import { dayString, GOAL_CATEGORY_VALUES, goalInputSchema } from '@/validation';

const numberText = z
  .string()
  .regex(/^\d*([.,]\d+)?$/, 'number')
  .max(14);

const formSchema = z
  .object({
    name: goalInputSchema.shape.name,
    category: z.enum(GOAL_CATEGORY_VALUES),
    startDate: dayString.nullable(),
    targetDate: dayString.nullable(),
    motivation: z.string().max(5_000),
    description: z.string().max(20_000),
    progressMethod: z.enum(['manual', 'numeric', 'milestones']),
    target: numberText,
    unit: z.string().max(30),
  })
  .refine((v) => v.progressMethod !== 'numeric' || Number(v.target.replace(',', '.')) > 0, {
    message: 'target',
    path: ['target'],
  })
  .refine((v) => !v.startDate || !v.targetDate || v.startDate <= v.targetDate, {
    message: 'order',
    path: ['targetDate'],
  });
type Values = z.infer<typeof formSchema>;

const fromDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Create / edit a goal (SPEC §13.1, approved design 18-create-goal): name, category, dates,
 * motivation, progress method (manual % / numeric target with unit / milestones), description.
 */
export function GoalForm({ goal }: { goal?: Goal }) {
  'use no memo'; // react-hook-form keeps mutable state; opt out of the React Compiler here.
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const { control, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: goal?.name ?? '',
      category: goal?.category ?? 'personal',
      startDate: goal?.startDate ?? localDay(new Date()),
      targetDate: goal?.targetDate ?? null,
      motivation: goal?.motivation ?? '',
      description: goal?.description ?? '',
      progressMethod: goal?.progressMethod ?? 'milestones',
      target: goal?.targetValue ? String(goal.targetValue) : '',
      unit: goal?.unit ?? '',
    },
  });
  const method = useWatch({ control, name: 'progressMethod' });
  const errors = formState.errors;

  const save = handleSubmit((v) => {
    const input = {
      name: v.name.trim(),
      category: v.category,
      startDate: v.startDate,
      targetDate: v.targetDate,
      motivation: v.motivation.trim() || null,
      description: v.description.trim() || null,
      progressMethod: v.progressMethod,
      targetValue:
        v.progressMethod === 'numeric'
          ? Number(v.target.replace(',', '.'))
          : (goal?.targetValue ?? null),
      unit: v.unit.trim() || null,
      manualPercent:
        v.progressMethod === 'manual' ? (goal?.manualPercent ?? 0) : (goal?.manualPercent ?? null),
      currentValue:
        v.progressMethod === 'numeric' ? (goal?.currentValue ?? 0) : (goal?.currentValue ?? null),
    };
    try {
      if (goal) {
        repos.goals.update(goal.id, input);
        toast({ message: t('progress.goalSaved') });
        if (router.canGoBack()) router.back();
      } else {
        const created = repos.goals.create(input);
        toast({ message: t('progress.goalCreated') });
        router.replace({ pathname: '/goal/[id]', params: { id: created.id } });
      }
    } catch (error) {
      console.error('[goal] save failed', error);
      toast({ message: t('forms.saveError') });
    }
  });

  return (
    <FormShell
      title={t(goal ? 'progress.editGoal' : 'progress.newGoal')}
      saveLabel={t(goal ? 'forms.save' : 'forms.create')}
      onSave={save}
      testID="goal-form">
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextField
            label={t('progress.goalName')}
            placeholder={t('progress.goalNamePlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            error={errors.name ? t('forms.required') : undefined}
            autoFocus={!goal}
            maxLength={200}
            testID="goal-name"
          />
        )}
      />
      <FormRow label={t('forms.task.category')} stacked>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <View style={styles.chips}>
              {GOAL_CATEGORY_VALUES.map((c) => (
                <Chip
                  key={c}
                  label={t(`progress.categories.${c}`)}
                  selected={field.value === c}
                  onPress={() => field.onChange(c)}
                />
              ))}
            </View>
          )}
        />
      </FormRow>
      {(['startDate', 'targetDate'] as const).map((name) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field }) => (
            <View style={styles.dateRow}>
              <View style={styles.flex}>
                <DateField
                  label={t(name === 'targetDate' ? 'progress.targetDate' : 'studio.startDate')}
                  value={field.value ? fromDay(field.value) : null}
                  onChange={(d) => field.onChange(localDay(d))}
                  testID={`goal-${name}`}
                />
              </View>
              {field.value ? (
                <Button
                  label={t('common.clear')}
                  variant="quiet"
                  onPress={() => field.onChange(null)}
                />
              ) : null}
            </View>
          )}
        />
      ))}
      <FormRow label={t('progress.progressMethod')} stacked>
        <Controller
          control={control}
          name="progressMethod"
          render={({ field }) => (
            <SegmentedControl
              segments={[
                { value: 'milestones', label: t('progress.methods.milestones') },
                { value: 'numeric', label: t('progress.methods.numeric') },
                { value: 'manual', label: t('progress.methods.manual') },
              ]}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel={t('progress.progressMethod')}
              testID="goal-method"
            />
          )}
        />
        {method === 'numeric' ? (
          <View style={styles.dateRow}>
            <View style={styles.flex}>
              <Controller
                control={control}
                name="target"
                render={({ field }) => (
                  <TextField
                    label={t('progress.targetValue')}
                    value={field.value}
                    onChangeText={field.onChange}
                    keyboardType="decimal-pad"
                    error={errors.target ? t('progress.targetRequired') : undefined}
                    testID="goal-target"
                  />
                )}
              />
            </View>
            <View style={styles.flex}>
              <Controller
                control={control}
                name="unit"
                render={({ field }) => (
                  <TextField
                    label={t('forms.habit.unit')}
                    placeholder={t('progress.unitPlaceholder')}
                    value={field.value}
                    onChangeText={field.onChange}
                    maxLength={30}
                  />
                )}
              />
            </View>
          </View>
        ) : null}
      </FormRow>
      <Controller
        control={control}
        name="motivation"
        render={({ field }) => (
          <TextField
            label={t('progress.motivation')}
            placeholder={t('progress.motivationPlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            multiline
            maxLength={5_000}
            testID="goal-motivation"
          />
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextField
            label={t('forms.task.description')}
            value={field.value}
            onChangeText={field.onChange}
            multiline
            maxLength={20_000}
          />
        )}
      />
    </FormShell>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs },
  flex: { flex: 1 },
}));
