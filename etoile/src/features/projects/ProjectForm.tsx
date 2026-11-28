import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, View } from 'react-native';
import { z } from 'zod';

import {
  Button,
  Chip,
  DateField,
  SegmentedControl,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { useCategories } from '@/db/live';
import type { Project } from '@/db/repositories';
import { PRIORITIES } from '@/db/schema/planner';
import { localDay } from '@/domain/dates';
import { DEFAULT_PROJECT_CATEGORIES, PROJECT_STATUS_ORDER } from '@/domain/projects';
import { HABIT_COLOURS } from '@/features/habits/appearance';
import { FormRow, FormShell } from '@/features/quick-create/FormShell';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { dayString, projectInputSchema } from '@/validation';

const formSchema = z.object({
  name: projectInputSchema.shape.name,
  description: z.string().max(20_000),
  categoryId: z.string().nullable(),
  color: z.string().nullable(),
  startDate: dayString.nullable(),
  deadline: dayString.nullable(),
  priority: z.enum(PRIORITIES),
  status: z.enum(PROJECT_STATUS_ORDER),
  progressMethod: z.enum(['tasks', 'milestones']),
});
type Values = z.infer<typeof formSchema>;

const fromDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Create / edit a project (SPEC §12.1, approved design 13-create-project): name, category (the
 * spec's defaults are created on first use), cover colour, start date, deadline, priority, status,
 * progress method and description. The deadline shows in the calendar by itself.
 */
export function ProjectForm({ project }: { project?: Project }) {
  'use no memo'; // react-hook-form keeps mutable state; opt out of the React Compiler here.
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const categories = useCategories('project');

  useEffect(() => {
    // Spec defaults once, when the user has no project categories yet (onboarding may have made some).
    if (categories && categories.length === 0) {
      DEFAULT_PROJECT_CATEGORIES.forEach((key, i) =>
        repos.categories.create({
          scope: 'project',
          name: t(`studio.projectCategories.${key}`),
          isDefault: true,
          sortOrder: i,
        }),
      );
    }
  }, [categories, repos]);

  const { control, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: project?.name ?? '',
      description: project?.description ?? '',
      categoryId: project?.categoryId ?? null,
      color: project?.color ?? 'rosewood',
      startDate: project?.startDate ?? null,
      deadline: project?.deadline ?? null,
      priority: (project?.priority as Values['priority']) ?? 'medium',
      status: project?.status ?? 'planned',
      progressMethod: project?.progressMethod ?? 'tasks',
    },
  });

  const save = handleSubmit((v) => {
    const input = { ...v, name: v.name.trim(), description: v.description.trim() || null };
    try {
      if (project) {
        repos.projects.update(project.id, input);
        toast({ message: t('studio.projectSaved') });
        if (router.canGoBack()) router.back();
      } else {
        const created = repos.projects.create(input);
        toast({ message: t('studio.projectCreated') });
        router.replace({ pathname: '/project/[id]', params: { id: created.id } });
      }
    } catch (error) {
      console.error('[project] save failed', error);
      toast({ message: t('forms.saveError') });
    }
  });

  return (
    <FormShell
      title={t(project ? 'studio.editProject' : 'studio.newProject')}
      saveLabel={t(project ? 'forms.save' : 'forms.create')}
      onSave={save}
      testID="project-form">
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextField
            label={t('studio.projectName')}
            value={field.value}
            onChangeText={field.onChange}
            error={formState.errors.name ? t('forms.required') : undefined}
            autoFocus={!project}
            maxLength={200}
            testID="project-name"
          />
        )}
      />
      {categories?.length ? (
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
      <FormRow label={t('forms.habit.colour')} stacked>
        <Controller
          control={control}
          name="color"
          render={({ field }) => (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {HABIT_COLOURS.map((key) => {
                const selected = field.value === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => field.onChange(key)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={t(`forms.habit.colours.${key}`)}
                    style={[
                      styles.swatch,
                      { backgroundColor: theme.colors[key] },
                      selected && styles.swatchSelected,
                    ]}>
                    {selected ? (
                      <Check
                        size={theme.iconSize.sm}
                        color={
                          key === 'text' || key === 'primary' ? theme.colors.bg : theme.colors.text
                        }
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}
        />
      </FormRow>
      {(['startDate', 'deadline'] as const).map((name) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field }) => (
            <View style={styles.dateRow}>
              <View style={styles.flex}>
                <DateField
                  label={t(name === 'deadline' ? 'studio.deadline' : 'studio.startDate')}
                  value={field.value ? fromDay(field.value) : null}
                  onChange={(d) => field.onChange(localDay(d))}
                  testID={`project-${name}`}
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
            />
          )}
        />
      </FormRow>
      <FormRow label={t('tasks.status')} stacked>
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <View style={styles.chips}>
              {PROJECT_STATUS_ORDER.map((s) => (
                <Chip
                  key={s}
                  label={t(`studio.status.${s}`)}
                  selected={field.value === s}
                  onPress={() => field.onChange(s)}
                />
              ))}
            </View>
          )}
        />
      </FormRow>
      <FormRow label={t('studio.progressMethod')} stacked>
        <Controller
          control={control}
          name="progressMethod"
          render={({ field }) => (
            <SegmentedControl
              segments={[
                { value: 'tasks', label: t('studio.byTasks') },
                { value: 'milestones', label: t('studio.byMilestones') },
              ]}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel={t('studio.progressMethod')}
            />
          )}
        />
      </FormRow>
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
      <Text variant="caption" color="textSecondary">
        {t('studio.deadlineHint')}
      </Text>
    </FormShell>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchSelected: { borderWidth: 2, borderColor: t.colors.text },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs },
  flex: { flex: 1 },
}));
