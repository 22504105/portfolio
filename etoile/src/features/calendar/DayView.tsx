import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ChevronRight, Inbox, NotebookPen } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { EntityMarker, SectionHeader, Text, useToast } from '@/components/ui';
import { deviceTimeZone } from '@/config/timezone';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Task } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import type { Day } from '@/domain/dates';
import { hhmmToMinutes, minutesToHhmm } from '@/domain/time';
import { createTodayActions } from '@/features/today/actions';
import { TaskRow } from '@/features/today/sections';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { openEntry } from './format';
import { TimeGrid } from './TimeGrid';
import { useAgenda } from './useAgenda';

/**
 * Day view = daily planner (SPEC §11.1, approved design 06-calendar-day): all-day strip, time grid
 * over planner hours, the day's untimed tasks under the grid, the Inbox and the evening reflection
 * at the bottom. Tapping an empty slot starts a new event at that time.
 */
export function DayView({
  day,
  today,
  plannerStart,
  plannerEnd,
  timeFormat,
  now,
}: {
  day: Day;
  today: Day;
  plannerStart: string;
  plannerEnd: string;
  timeFormat: '24h' | '12h';
  now: Date;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const agendas = useAgenda(day, day);
  const agenda = agendas.get(day);
  const timeZone = deviceTimeZone();
  const gridStart = hhmmToMinutes(plannerStart);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const counts = useRepoQuery(
    ['tasks', 'daily_reflections'],
    (r) => ({ inbox: r.tasks.listInbox().length, reflection: r.reflections.get(day) }),
    [day],
  );
  // Full task rows for the untimed list (agenda keeps only what the grid needs).
  const untimed = useRepoQuery(
    ['tasks'],
    (r) => r.tasks.listForDay(day).filter((x) => !x.startAt && x.status !== 'cancelled'),
    [day],
  );

  const actions = useMemo(
    () =>
      createTodayActions({
        repos,
        toast,
        day,
        feedback: {
          success: () =>
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
          selection: () => Haptics.selectionAsync().catch(() => {}),
        },
      }),
    [repos, toast, day],
  );

  const allDayStrip = agenda?.allDay.length ? (
    <View style={styles.allDay}>
      {agenda.allDay.map((e) => (
        <Pressable
          key={e.key}
          onPress={() => openEntry(e)}
          accessibilityRole="button"
          style={styles.allDayChip}>
          <EntityMarker kind="event" size={8} />
          <Text variant="label" numberOfLines={1} style={styles.flex}>
            {e.title}
          </Text>
          <Text variant="caption" color="textSecondary">
            {t('calendar.allDay')}
          </Text>
        </Pressable>
      ))}
    </View>
  ) : null;

  const below = (
    <View style={styles.root}>
      <View style={styles.section}>
        <SectionHeader
          title={t('calendar.notScheduled')}
          meta={untimed.length ? t('count.tasks', { count: untimed.length }) : undefined}
        />
        {untimed.length ? (
          untimed.map((task: Task) => (
            <TaskRow
              key={task.id}
              task={task}
              onToggle={actions.setTaskDone}
              testID={`day-task-${task.id}`}
            />
          ))
        ) : (
          <Text variant="label" color="textSecondary">
            {t('calendar.noUntimed')}
          </Text>
        )}
        {agenda?.deadlines.map((d) => (
          <View key={`${d.kind}:${d.id}`} style={styles.deadline}>
            <EntityMarker kind={d.kind === 'project' ? 'projectDeadline' : 'goalDeadline'} />
            <Text variant="label" style={styles.flex}>
              {d.title}
            </Text>
            <Text variant="caption" color="textSecondary">
              {t(d.kind === 'project' ? 'calendar.projectDeadline' : 'calendar.goalDeadline')}
            </Text>
          </View>
        ))}
      </View>

      <LinkRow
        icon={<Inbox size={theme.iconSize.md} color={theme.colors.text} />}
        title={t('inbox.title')}
        meta={counts.inbox ? String(counts.inbox) : undefined}
        onPress={() => router.push('/inbox')}
        testID="day-inbox"
      />
      <LinkRow
        icon={<NotebookPen size={theme.iconSize.md} color={theme.colors.text} />}
        title={t('reflection.eyebrow')}
        meta={counts.reflection ? t('reflection.saved') : t('reflection.add')}
        onPress={() => router.push({ pathname: '/reflection/[date]', params: { date: day } })}
        testID="day-reflection"
      />
    </View>
  );

  return (
    <View style={styles.fill} testID="calendar-day">
      <TimeGrid
        days={[day]}
        agendas={agendas}
        timeZone={timeZone}
        gridStart={gridStart}
        gridEnd={hhmmToMinutes(plannerEnd)}
        compact={false}
        timeFormat={timeFormat}
        now={now}
        initialMinute={day === today ? nowMinutes - 60 : gridStart}
        onPressEntry={openEntry}
        onPressSlot={(d, minute) =>
          router.push({
            pathname: '/create/[kind]',
            params: { kind: 'event', date: d, time: minutesToHhmm(minute) },
          })
        }
        header={allDayStrip}
        footer={below}
        testID="day-grid"
      />
    </View>
  );
}

function LinkRow({
  icon,
  title,
  meta,
  onPress,
  testID,
}: {
  icon: React.ReactNode;
  title: string;
  meta?: string;
  onPress: () => void;
  testID?: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={meta ? `${title}, ${meta}` : title}
      testID={testID}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      {icon}
      <Text variant="bodyStrong" style={styles.flex}>
        {title}
      </Text>
      {meta ? (
        <Text variant="label" color="textSecondary">
          {meta}
        </Text>
      ) : null}
      <ChevronRight size={theme.iconSize.sm} color={theme.colors.textSecondary} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.md, marginTop: t.spacing.md },
  fill: { flex: 1 },
  flex: { flex: 1 },
  allDay: { gap: t.spacing.xxs },
  allDayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.xs,
    backgroundColor: t.colors.blush,
    borderRadius: t.radius.sm,
    paddingHorizontal: t.spacing.sm,
    minHeight: 36,
  },
  section: { gap: t.spacing.xxs },
  deadline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: t.touchTarget,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: t.touchTarget + t.spacing.xs,
    borderTopWidth: t.borderWidth.hairline,
    borderTopColor: t.colors.border,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
}));
