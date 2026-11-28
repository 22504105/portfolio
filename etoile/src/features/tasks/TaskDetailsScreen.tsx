import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  Button,
  Checkbox,
  Chip,
  DateField,
  EmptyState,
  IconButton,
  ReorderableList,
  Select,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import type { Task } from '@/db/repositories';
import { TASK_STATUSES } from '@/db/schema/planner';
import { useRepoQuery } from '@/db/useRepoQuery';
import { addDays, localDay, type Day } from '@/domain/dates';
import { changedSortOrders, moveItem } from '@/domain/tasks';
import { formatClock, isoToHhmm } from '@/domain/time';
import { longDate } from '@/features/calendar/format';
import { describeRRule } from '@/features/recurrence/RecurrencePicker';
import { currentLocale, t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

/** "Today", "Tomorrow", a long date or "Inbox". */
export function dayLabel(day: Day | null, today: Day): string {
  if (day === null) return t('forms.task.inbox');
  if (day === today) return t('forms.task.today');
  if (day === addDays(today, 1)) return t('forms.task.tomorrow');
  return longDate(day);
}

/**
 * Reschedule / Undo shared by task details and the Inbox: quick Today / Tomorrow / pick date /
 * Inbox, with an Undo toast that restores the previous day and time.
 */
export function useReschedule() {
  const repos = useRepositories();
  const toast = useToast();
  return (task: Pick<Task, 'id'>, date: Day | null) => {
    const previous = repos.tasks.reschedule(task.id, date);
    if (!previous) return;
    Haptics.selectionAsync().catch(() => {});
    toast({
      message: date
        ? t('tasks.movedTo', { day: dayLabel(date, localDay(new Date())) })
        : t('tasks.movedToInbox'),
      onUndo: () => repos.tasks.restoreSchedule(task.id, previous),
    });
  };
}

/** Task details (approved design 07-task-details): complete, subtasks, reschedule, duplicate, delete. */
export function TaskDetailsScreen({ id }: { id: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const reschedule = useReschedule();
  const [newSubtask, setNewSubtask] = useState('');
  const [picking, setPicking] = useState(false);
  const today = localDay(new Date());
  const timeFormat = (preferences?.timeFormat ?? '24h') as '24h' | '12h';

  const data = useRepoQuery(
    ['tasks', 'task_subtasks', 'categories'],
    (r) => {
      const task = r.tasks.get(id);
      if (!task) return null;
      const category = task.categoryId
        ? r.categories.list('task').find((c) => c.id === task.categoryId)
        : undefined;
      return { task, subtasks: r.subtasks.list(id), category };
    },
    [id],
  );

  if (!data) {
    return (
      <Screen header={<TopBar />} testID="screen-task">
        <EmptyState title={t('tasks.notFound')} />
      </Screen>
    );
  }
  const { task, subtasks, category } = data;
  const done = task.status === 'completed';
  const doneSubtasks = subtasks.filter((s) => s.completedAt).length;

  const toggle = (checked: boolean) => {
    if (checked) {
      const { nextId } = repos.tasks.complete(task.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast({
        message: nextId ? t('tasks.completedNext') : t('today.taskCompleted'),
        onUndo: () => repos.tasks.reopen(task.id, nextId),
      });
    } else {
      repos.tasks.reopen(task.id);
    }
  };

  const remove = () => {
    repos.tasks.remove(task.id);
    toast({ message: t('tasks.deleted'), onUndo: () => repos.tasks.restore(task.id) });
    if (router.canGoBack()) router.back();
  };

  const when = [
    dayLabel(task.date, today),
    task.startAt ? formatClock(isoToHhmm(task.startAt), timeFormat, currentLocale()) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen header={<TopBar />} testID="screen-task">
      <View style={styles.titleRow}>
        <Checkbox
          checked={done}
          onChange={toggle}
          shape="round"
          accessibilityLabel={t('today.complete', { title: task.title })}
          testID="task-complete-check"
        />
        <Text
          variant="headline"
          color={done ? 'textSecondary' : 'text'}
          style={[styles.flex, done && styles.struck]}
          accessibilityRole="header">
          {task.title}
        </Text>
      </View>

      <View>
        {task.priority === 'high' || task.priority === 'urgent' ? (
          <Row label={t('forms.task.priority')}>
            <Chip
              label={t(`priority.${task.priority}`)}
              tone={task.priority === 'urgent' ? 'primary' : 'blush'}
            />
          </Row>
        ) : (
          <Row label={t('forms.task.priority')} value={t(`priority.${task.priority}`)} />
        )}
        <Row label={t('forms.task.date')} value={when} />
        <Select
          label={t('tasks.status')}
          value={task.status}
          options={TASK_STATUSES.map((s) => ({ value: s, label: t(`tasks.statuses.${s}`) }))}
          onChange={(status) => repos.tasks.setStatus(task.id, status)}
          testID="task-status"
        />
        {task.rrule ? (
          <Row
            label={t('recurrence.label')}
            value={describeRRule(task.rrule, preferences?.weekStart ?? 1)}
          />
        ) : null}
        {category ? <Row label={t('forms.task.category')} value={category.name} /> : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text variant="eyebrow" color="textSecondary">
            {t('tasks.subtasks')}
          </Text>
          {subtasks.length ? (
            <Text variant="caption" color="textSecondary">
              {t('a11y.progress', { done: doneSubtasks, total: subtasks.length })}
            </Text>
          ) : null}
        </View>
        <ReorderableList
          items={subtasks}
          keyOf={(s) => s.id}
          onReorder={(from, to) =>
            repos.subtasks.setSortOrders(changedSortOrders(moveItem(subtasks, from, to)))
          }
          renderItem={(s) => (
            <View style={styles.subtask}>
              <View style={styles.flex}>
                <Checkbox
                  checked={!!s.completedAt}
                  onChange={(checked) => repos.subtasks.setDone(s.id, checked)}
                  label={s.title}
                  testID={`subtask-${s.id}`}
                />
              </View>
              <IconButton
                icon={X}
                accessibilityLabel={t('tasks.removeSubtask', { title: s.title })}
                onPress={() => {
                  repos.subtasks.remove(s.id);
                  toast({
                    message: t('tasks.subtaskRemoved'),
                    onUndo: () => repos.subtasks.restore(s.id),
                  });
                }}
              />
            </View>
          )}
          testID="subtasks"
        />
        <TextField
          label={t('tasks.addSubtask')}
          value={newSubtask}
          onChangeText={setNewSubtask}
          onSubmitEditing={() => {
            const title = newSubtask.trim();
            if (!title) return;
            repos.subtasks.add({ taskId: task.id, title, sortOrder: subtasks.length });
            setNewSubtask('');
          }}
          returnKeyType="done"
          submitBehavior="submit"
          maxLength={500}
          testID="subtask-new"
        />
      </View>

      {task.description ? (
        <View style={styles.section}>
          <Text variant="eyebrow" color="textSecondary">
            {t('forms.task.description')}
          </Text>
          <Text variant="body">{task.description}</Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        {!done ? (
          <Button label={t('tasks.complete')} onPress={() => toggle(true)} testID="task-complete" />
        ) : null}
        <Button
          label={t('tasks.edit')}
          variant="secondary"
          onPress={() => router.push({ pathname: '/task/[id]/edit', params: { id: task.id } })}
          testID="task-edit"
        />
        <Button
          label={t('tasks.duplicate')}
          variant="secondary"
          onPress={() => {
            repos.tasks.duplicate(task.id);
            toast({ message: t('tasks.duplicated') });
          }}
          testID="task-duplicate"
        />
      </View>

      <View style={styles.section}>
        <Text variant="eyebrow" color="textSecondary">
          {t('tasks.moveTo')}
        </Text>
        <View style={styles.chips}>
          <Chip
            label={t('forms.task.today')}
            onPress={() => reschedule(task, today)}
            testID="task-move-today"
          />
          <Chip
            label={t('forms.task.tomorrow')}
            onPress={() => reschedule(task, addDays(today, 1))}
            testID="task-move-tomorrow"
          />
          <Chip
            label={t('forms.task.pickDate')}
            onPress={() => setPicking((p) => !p)}
            testID="task-move-pick"
          />
          {task.date ? (
            <Chip
              label={t('forms.task.inbox')}
              onPress={() => reschedule(task, null)}
              testID="task-move-inbox"
            />
          ) : null}
        </View>
        {picking ? (
          <DateField
            label={t('forms.task.pickDate')}
            value={null}
            onChange={(d) => {
              setPicking(false);
              reschedule(task, localDay(d));
            }}
            testID="task-move-date"
          />
        ) : null}
      </View>

      <Button
        label={t('tasks.delete')}
        variant="destructive"
        onPress={remove}
        style={styles.center}
        testID="task-delete"
      />
      <View style={{ height: theme.spacing.md }} />
    </Screen>
  );
}

function Row({
  label,
  value,
  children,
}: {
  label: string;
  value?: string;
  children?: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.row} accessible accessibilityLabel={value ? `${label}: ${value}` : label}>
      <Text variant="eyebrow" color="textSecondary" style={styles.rowLabel}>
        {label}
      </Text>
      {value ? (
        <Text variant="body" style={styles.flex}>
          {value}
        </Text>
      ) : (
        <View style={styles.flex}>{children}</View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  flex: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    minHeight: 52,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  rowLabel: { width: 96 },
  section: { gap: t.spacing.xs },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  subtask: { flexDirection: 'row', alignItems: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  center: { alignSelf: 'center' },
}));
