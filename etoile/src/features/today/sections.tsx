import { router } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import {
  Button,
  Checkbox,
  Chip,
  EntityMarker,
  SectionHeader,
  Text,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Deadline, Task } from '@/db/repositories';
import { diffDays, type Day } from '@/domain/dates';
import type { EventEntry } from '@/domain/agenda';
import { openEntry, openTask } from '@/features/calendar/format';
import { isoToHhmm, formatClock } from '@/domain/time';
import { HabitIcon, isHabitIconKey } from '@/features/habits/appearance';
import { currentLocale, t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import type { TodayHabit } from './useToday';

export type TaskRowProps = {
  task: Task;
  onToggle: (task: Task, done: boolean) => void;
  categoryName?: string;
  trailing?: string;
  testID?: string;
};

export function TaskRow({ task, onToggle, categoryName, trailing, testID }: TaskRowProps) {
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
      <Pressable
        onPress={() => openTask(task.id)}
        accessibilityRole="button"
        accessibilityLabel={task.title}
        accessibilityHint={t('inbox.openHint')}
        testID={testID ? `${testID}-open` : undefined}
        style={({ pressed }) => [styles.taskText, pressed && styles.pressed]}>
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
      </Pressable>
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

/** Today's timed tasks and events in time order, all-day events first. */
export function ScheduleSection({
  tasks,
  events = [],
  allDay = [],
  timeFormat,
  onToggle,
  categoryName,
}: {
  tasks: Task[];
  /** Today's timed event occurrences (Phase 2). */
  events?: EventEntry[];
  allDay?: EventEntry[];
  timeFormat: '24h' | '12h';
  onToggle: TaskRowProps['onToggle'];
  categoryName: (id: string | null) => string | undefined;
}) {
  const styles = useStyles();
  const clock = (iso: string) => formatClock(isoToHhmm(iso), timeFormat, currentLocale());
  const items = [
    ...tasks.map((task) => ({ at: task.startAt!, task, event: null })),
    ...events.map((event) => ({ at: event.startAt, task: null, event })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const total = items.length + allDay.length;
  return (
    <View style={styles.section} testID="today-schedule">
      <SectionHeader
        title={t('today.schedule')}
        meta={total ? t('count.items', { count: total }) : undefined}
      />
      {total === 0 ? (
        <View style={styles.quietEmpty}>
          <Text variant="body" color="textSecondary" align="center">
            {t('today.scheduleEmpty')}
          </Text>
          <Text variant="caption" color="textSecondary" align="center">
            {t('today.scheduleHint')}
          </Text>
        </View>
      ) : (
        <>
          {allDay.map((event) => (
            <EventRow key={event.key} event={event} trailing={t('calendar.allDay')} />
          ))}
          {items.map((item) =>
            item.task ? (
              <TaskRow
                key={item.task.id}
                task={item.task}
                onToggle={onToggle}
                categoryName={categoryName(item.task.categoryId)}
                trailing={clock(item.at)}
                testID={`schedule-task-${item.task.id}`}
              />
            ) : (
              <EventRow key={item.event!.key} event={item.event!} trailing={clock(item.at)} />
            ),
          )}
        </>
      )}
    </View>
  );
}

function EventRow({ event, trailing }: { event: EventEntry; trailing: string }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => openEntry(event)}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${trailing}`}
      testID={`schedule-event-${event.key}`}
      style={({ pressed }) => [styles.taskRow, pressed && styles.pressed]}>
      <View style={styles.eventMarker}>
        <EntityMarker kind="event" size={10} />
      </View>
      <View style={styles.taskText}>
        <Text variant="body" numberOfLines={2}>
          {event.title}
        </Text>
        {event.subtitle ? (
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {event.subtitle}
          </Text>
        ) : null}
      </View>
      <Text variant="numeric" color="textSecondary">
        {trailing}
      </Text>
    </Pressable>
  );
}

const addTaskToday = () =>
  router.push({ pathname: '/create/[kind]', params: { kind: 'task', date: 'today' } });

export function TasksSection({
  tasks,
  onToggle,
  categoryName,
  inboxCount = 0,
  scheduledCount = 0,
}: {
  tasks: Task[];
  inboxCount?: number;
  /** Timed tasks of today: they are shown in Schedule, so this list may be empty without them. */
  scheduledCount?: number;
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
      {tasks.length === 0 && scheduledCount > 0 ? (
        <View style={styles.quietEmpty} testID="today-tasks-scheduled">
          <Text variant="body" color="textSecondary" align="center">
            {t('today.tasksInSchedule')}
          </Text>
          <Button
            label={t('today.addTask')}
            variant="ghost"
            onPress={addTaskToday}
            style={styles.center}
            testID="today-add-task"
          />
        </View>
      ) : tasks.length === 0 ? (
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
      <Button
        label={inboxCount ? t('today.inboxCount', { count: inboxCount }) : t('inbox.title')}
        variant="quiet"
        onPress={() => router.push('/inbox')}
        style={styles.start}
        testID="today-inbox"
      />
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
      onLongPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })}
      accessibilityActions={[{ name: 'longpress', label: t('progress.openHabit') }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'longpress')
          router.push({ pathname: '/habit/[id]', params: { id: habit.id } });
      }}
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
        <Text variant="caption" color="textSecondary">
          {t('progress.habitLongPressHint')}
        </Text>
      ) : null}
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

/** Project and goal deadlines in the next 7 days (SPEC §10), from their own tables. */
export function UpcomingSection({ deadlines, day }: { deadlines: Deadline[]; day: Day }) {
  const styles = useStyles();
  return (
    <View style={styles.section} testID="today-upcoming">
      <SectionHeader title={t('today.upcoming')} />
      {deadlines.map((d) => (
        <Pressable
          key={`${d.kind}:${d.id}`}
          onPress={() =>
            router.push(
              d.kind === 'project'
                ? { pathname: '/project/[id]', params: { id: d.id } }
                : { pathname: '/goal/[id]', params: { id: d.id } },
            )
          }
          accessibilityRole="button"
          testID={`today-deadline-${d.id}`}
          style={styles.taskRow}>
          <View style={styles.eventMarker}>
            <EntityMarker kind={d.kind === 'project' ? 'projectDeadline' : 'goalDeadline'} />
          </View>
          <Text variant="body" style={styles.taskText} numberOfLines={2}>
            {d.title}
          </Text>
          <Text variant="caption" color="textSecondary">
            {d.date === day
              ? t('forms.task.today')
              : t('count.inDays', { count: diffDays(day, d.date) })}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Quick note (SPEC §10): an inline field that creates a note in the Studio. */
export function QuickNoteSection() {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const [text, setText] = useState('');
  const save = () => {
    const body = text.trim();
    if (!body) return;
    const note = repos.notes.create({ bodyMd: body });
    setText('');
    toast({ message: t('today.noteSaved'), onUndo: () => repos.notes.remove(note.id) });
  };
  return (
    <View style={styles.section} testID="today-quick-note">
      <SectionHeader title={t('today.quickNote')} />
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={save}
        placeholder={t('today.quickNotePlaceholder')}
        placeholderTextColor={theme.colors.textSecondary}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        maxLength={5_000}
        accessibilityLabel={t('today.quickNote')}
        style={styles.quickNote}
        testID="today-quick-note-input"
      />
    </View>
  );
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
  start: { alignSelf: 'flex-start' },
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
  pressed: { backgroundColor: t.colors.surfaceAlt },
  eventMarker: { width: 22, alignItems: 'center' },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.spacing.xs,
  },
  later: { gap: t.spacing.xxs, paddingVertical: t.spacing.xs },
  quickNote: {
    ...t.typography.diary,
    color: t.colors.text,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
    paddingVertical: t.spacing.xs,
  },
}));
