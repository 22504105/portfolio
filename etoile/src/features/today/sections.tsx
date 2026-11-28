import { router } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';
import { Pressable, ScrollView, View } from 'react-native';

import { Button, Checkbox, Chip, SectionHeader, Text } from '@/components/ui';
import type { Task } from '@/db/repositories';
import { isoToHhmm, formatClock } from '@/domain/time';
import { HabitIcon, isHabitIconKey } from '@/features/habits/appearance';
import { currentLocale, t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import type { TodayHabit } from './useToday';

type TaskRowProps = {
  task: Task;
  onToggle: (task: Task, done: boolean) => void;
  categoryName?: string;
  trailing?: string;
  testID?: string;
};

function TaskRow({ task, onToggle, categoryName, trailing, testID }: TaskRowProps) {
  const styles = useStyles();
  const done = task.status === 'completed';
  const meta = [
    task.durationMinutes ? t('count.minutes', { count: task.durationMinutes }) : null,
    categoryName,
  ]
    .filter(Boolean)
    .join(' · ');
  const showPriority = !done && (task.priority === 'high' || task.priority === 'urgent');
  return (
    <View style={styles.taskRow} testID={testID}>
      <Checkbox
        checked={done}
        onChange={(checked) => onToggle(task, checked)}
        shape="round"
        accessibilityLabel={t('today.complete', { title: task.title })}
        testID={testID ? `${testID}-check` : undefined}
      />
      <View style={styles.taskText}>
        <Text
          variant="body"
          color={done ? 'textSecondary' : 'text'}
          style={done ? styles.struck : undefined}
          numberOfLines={2}>
          {task.title}
        </Text>
        {meta ? (
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      {showPriority ? (
        <Chip
          label={t(`priority.${task.priority as 'high' | 'urgent'}`)}
          tone={task.priority === 'urgent' ? 'primary' : 'blush'}
        />
      ) : null}
      {trailing ? (
        <Text variant="numeric" color="textSecondary">
          {trailing}
        </Text>
      ) : null}
    </View>
  );
}

/** Timed tasks in time order (events join in Phase 2). */
export function ScheduleSection({
  tasks,
  timeFormat,
  onToggle,
  categoryName,
}: {
  tasks: Task[];
  timeFormat: '24h' | '12h';
  onToggle: TaskRowProps['onToggle'];
  categoryName: (id: string | null) => string | undefined;
}) {
  const styles = useStyles();
  return (
    <View style={styles.section} testID="today-schedule">
      <SectionHeader
        title={t('today.schedule')}
        meta={tasks.length ? t('count.items', { count: tasks.length }) : undefined}
      />
      {tasks.length === 0 ? (
        <View style={styles.quietEmpty}>
          <Text variant="body" color="textSecondary" align="center">
            {t('today.scheduleEmpty')}
          </Text>
          <Text variant="caption" color="textSecondary" align="center">
            {t('today.scheduleHint')}
          </Text>
        </View>
      ) : (
        tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            onToggle={onToggle}
            categoryName={categoryName(task.categoryId)}
            trailing={formatClock(isoToHhmm(task.startAt!), timeFormat, currentLocale())}
            testID={`schedule-task-${task.id}`}
          />
        ))
      )}
    </View>
  );
}

const addTaskToday = () =>
  router.push({ pathname: '/create/[kind]', params: { kind: 'task', date: 'today' } });

export function TasksSection({
  tasks,
  onToggle,
  categoryName,
}: {
  tasks: Task[];
  onToggle: TaskRowProps['onToggle'];
  categoryName: (id: string | null) => string | undefined;
}) {
  const styles = useStyles();
  const done = tasks.filter((x) => x.status === 'completed').length;
  return (
    <View style={styles.section} testID="today-tasks">
      <SectionHeader
        title={t('today.tasks')}
        meta={tasks.length ? t('today.tasksMeta', { done, total: tasks.length }) : undefined}
      />
      {tasks.length === 0 ? (
        <View style={styles.quietEmpty} testID="today-tasks-empty">
          <Text variant="body" color="textSecondary" align="center">
            {t('today.tasksEmpty')}
          </Text>
          <Button
            label={t('today.addFirstTask')}
            onPress={addTaskToday}
            style={styles.center}
            testID="today-add-first-task"
          />
        </View>
      ) : (
        <>
          {tasks.map((task, i) => (
            <View key={task.id} style={i < tasks.length - 1 ? styles.divider : undefined}>
              <TaskRow
                task={task}
                onToggle={onToggle}
                categoryName={categoryName(task.categoryId)}
                testID={`today-task-${task.id}`}
              />
            </View>
          ))}
          <Button
            label={t('today.addTask')}
            variant="ghost"
            onPress={addTaskToday}
            style={styles.center}
            testID="today-add-task"
          />
        </>
      )}
    </View>
  );
}

function habitValue({ habit, log }: TodayHabit): string {
  const quantity = log?.quantity ?? 0;
  if (habit.trackingType === 'duration') return t('count.minutes', { count: quantity });
  return `${quantity}/${habit.targetQuantity ?? 1}`;
}

function HabitCircle({ item, onPress }: { item: TodayHabit; onPress: (item: TodayHabit) => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const { habit, done } = item;
  const isQuantity = habit.trackingType !== 'done';
  const value = isQuantity
    ? habitValue(item)
    : t(done ? 'today.habitA11yDone' : 'today.habitA11yNotDone');
  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole={isQuantity ? 'button' : 'checkbox'}
      accessibilityState={isQuantity ? undefined : { checked: done }}
      accessibilityLabel={t('today.habitA11y', { name: habit.name, value })}
      accessibilityHint={t(isQuantity ? 'today.habitQuantityHint' : 'today.habitHint')}
      testID={`today-habit-${habit.id}`}
      style={styles.habit}>
      <View style={[styles.circle, done && styles.circleDone]}>
        {done ? (
          <Check size={theme.iconSize.md} color={theme.colors.text} strokeWidth={2.5} />
        ) : isQuantity ? (
          <Text variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {habitValue(item)}
          </Text>
        ) : isHabitIconKey(habit.icon) ? (
          <HabitIcon iconKey={habit.icon} size={theme.iconSize.md} color={theme.colors.text} />
        ) : null}
      </View>
      <Text variant="caption" numberOfLines={1} align="center" style={styles.habitLabel}>
        {habit.name}
      </Text>
    </Pressable>
  );
}

export function HabitsSection({
  habits,
  onToggle,
  onLog,
  hasAnyHabit,
}: {
  habits: TodayHabit[];
  onToggle: (item: TodayHabit) => void;
  onLog: (item: TodayHabit) => void;
  hasAnyHabit: boolean;
}) {
  const styles = useStyles();
  const done = habits.filter((h) => h.done).length;
  const createHabit = (name?: string) =>
    router.push({
      pathname: '/create/[kind]',
      params: name ? { kind: 'habit', name } : { kind: 'habit' },
    });

  return (
    <View style={styles.section} testID="today-habits">
      <SectionHeader
        title={t('today.habits')}
        meta={habits.length ? t('today.habitsMeta', { done, total: habits.length }) : undefined}
      />
      {habits.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.habits}>
          {habits.map((item) => (
            <HabitCircle
              key={item.habit.id}
              item={item}
              onPress={item.habit.trackingType === 'done' ? onToggle : onLog}
            />
          ))}
        </ScrollView>
      ) : (
        <View style={styles.quietEmpty} testID="today-habits-empty">
          <Text variant="body" color="textSecondary" align="center">
            {t('today.habitsEmpty')}
          </Text>
          <Button
            label={t('today.startHabit')}
            variant="secondary"
            icon={<PlusIcon />}
            onPress={() => createHabit()}
            style={styles.center}
            testID="today-start-habit"
          />
          {!hasAnyHabit ? (
            <View style={styles.suggestions}>
              <Text variant="caption" color="textSecondary">
                {t('today.try')}
              </Text>
              {(['water', 'read', 'journal'] as const).map((key) => (
                <Chip
                  key={key}
                  label={`✦ ${t(`today.suggestions.${key}`)}`}
                  tone="sage"
                  onPress={() => createHabit(t(`today.suggestions.${key}`))}
                  testID={`today-suggestion-${key}`}
                />
              ))}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function PlusIcon() {
  const theme = useTheme();
  return <Plus size={theme.iconSize.sm} color={theme.colors.text} />;
}

/** A section whose feature ships in a later phase: honest, quiet, no fake data. */
export function LaterSection({
  title,
  body,
  phase,
  testID,
}: {
  title: string;
  body: string;
  phase: string;
  testID?: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.section} testID={testID}>
      <SectionHeader title={title} />
      <View style={styles.later}>
        <Text variant="label" color="textSecondary">
          {body}
        </Text>
        <Text variant="caption" color="primary">
          ✦ {t('today.laterPhase', { phase })}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.spacing.xs },
  quietEmpty: { gap: t.spacing.sm, paddingVertical: t.spacing.md, alignItems: 'stretch' },
  center: { alignSelf: 'center' },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: t.touchTarget,
    paddingVertical: t.spacing.xs,
  },
  taskText: { flex: 1, gap: 2 },
  struck: { textDecorationLine: 'line-through' },
  divider: { borderBottomWidth: t.borderWidth.hairline, borderBottomColor: t.colors.border },
  habits: { gap: t.spacing.md, paddingVertical: t.spacing.xxs },
  habit: { width: 64, alignItems: 'center', gap: t.spacing.xxs },
  circle: {
    width: 52,
    height: 52,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.sage,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: t.spacing.xxs,
  },
  circleDone: { backgroundColor: t.colors.sage, borderColor: t.colors.sage },
  habitLabel: { alignSelf: 'stretch' },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.spacing.xs,
  },
  later: { gap: t.spacing.xxs, paddingVertical: t.spacing.xs },
}));
