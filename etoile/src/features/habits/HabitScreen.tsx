import { router } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { Button, EmptyState, IconButton, SectionHeader, Text, useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Habit } from '@/db/repositories';
import { usePreferences } from '@/db/hooks';
import { useRepoQuery } from '@/db/useRepoQuery';
import { addMonths } from '@/domain/calendar';
import { localDay } from '@/domain/dates';
import { habitStats, monthHeatmap, pauseStartDay, type HeatCell } from '@/domain/habitStats';
import { weekdayOrder } from '@/domain/weekdays';
import { formatDay, weekdayName } from '@/features/calendar/dateFormat';
import { HabitLogSheet } from '@/features/today/HabitLogSheet';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

function quantityText(habit: Habit, quantity: number): string {
  if (habit.trackingType === 'duration') return t('count.minutes', { count: quantity });
  if (habit.trackingType === 'done') return t('progress.done');
  return habit.unit ? `${quantity} ${habit.unit}` : String(quantity);
}

function frequencyText(habit: Habit, weekStart: number): string {
  if (habit.frequencyType === 'daily') return t('forms.habit.daily');
  if (habit.frequencyType === 'times_per_week')
    return t('progress.timesPerWeek', { count: habit.timesPerWeek ?? 1 });
  return weekdayOrder(weekStart)
    .filter((d) => ((habit.weekdays ?? 0) & (1 << d)) !== 0)
    .map((d) => weekdayName(d, 'short'))
    .join(' · ');
}

/**
 * Habit details (SPEC §13.2, approved design 20-habit-details): current / longest streak,
 * completion rate, this week and month, a month heatmap that doubles as the history calendar
 * (tap a past day to mark or log it), recent history, pause / resume, archive, delete. Missed days
 * are shown neutrally; the language stays encouraging.
 */
export function HabitScreen({ id }: { id: string }) {
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const weekStart = preferences?.weekStart ?? 1;
  const today = localDay(new Date());
  const [month, setMonth] = useState(today);
  const [logging, setLogging] = useState<{ day: string; initial: number } | null>(null);

  const data = useRepoQuery(
    ['habits', 'habit_logs', 'habit_pauses'],
    (r) => {
      const habit = r.habits.get(id);
      if (!habit) return null;
      const logs = r.habitLogs.listForHabit(id, habit.startDate, today);
      const pauses = r.habitPauses.list(id);
      return {
        habit,
        logs,
        pauses,
        paused: r.habitPauses.isPaused(id),
        stats: habitStats(habit, logs, pauses, today, weekStart),
        grid: monthHeatmap(habit, logs, pauses, month, today, weekStart),
      };
    },
    [id, today, weekStart, month],
  );

  if (!data) {
    return (
      <Screen header={<TopBar />} testID="screen-habit">
        <EmptyState title={t('progress.habitMissing')} />
      </Screen>
    );
  }
  const { habit, logs, stats, grid, paused } = data;
  const history = [...logs]
    .filter((l) => l.quantity > 0)
    .sort((a, b) => (a.logDate < b.logDate ? 1 : -1))
    .slice(0, 10);

  const pressDay = (cell: HeatCell) => {
    if (cell.state === 'future' || cell.state === 'before' || habit.archivedAt) return;
    const log = logs.find((l) => l.logDate === cell.day);
    if (habit.trackingType !== 'done') {
      setLogging({ day: cell.day, initial: log?.quantity ?? 0 });
      return;
    }
    if (log) {
      repos.habitLogs.clear(id, cell.day);
      toast({
        message: t('today.habitCleared', { name: habit.name }),
        onUndo: () =>
          repos.habitLogs.set({ habitId: id, logDate: cell.day, quantity: log.quantity }),
      });
    } else {
      repos.habitLogs.set({ habitId: id, logDate: cell.day, quantity: 1 });
    }
  };

  const encouragement =
    stats.current > 0
      ? t('progress.streakKeep', { count: stats.current })
      : t('progress.streakNew');
  const target =
    habit.trackingType === 'done' ? null : quantityText(habit, habit.targetQuantity ?? 1);

  return (
    <Screen
      header={
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <TopBar title={t('today.habits')} />
          </View>
          <Button
            label={t('events.edit')}
            variant="ghost"
            onPress={() => router.push({ pathname: '/habit/[id]/edit', params: { id } })}
            testID="habit-edit"
          />
        </View>
      }
      testID="screen-habit">
      <View style={styles.head}>
        <Text variant="eyebrow" color="textSecondary">
          {frequencyText(habit, weekStart)}
          {paused ? ` · ${t('progress.paused')}` : ''}
          {habit.archivedAt ? ` · ${t('progress.archived')}` : ''}
        </Text>
        <Text variant="headline" accessibilityRole="header">
          {habit.name}
        </Text>
        {target ? (
          <Text variant="label" color="textSecondary">
            {t('progress.targetLabel', { value: target })}
          </Text>
        ) : null}
      </View>

      <View style={styles.figures}>
        <Figure
          value={t('count.days', { count: stats.current })}
          label={t('progress.currentStreak')}
        />
        <Figure
          value={t('count.days', { count: stats.longest })}
          label={t('progress.longestStreak')}
        />
        <Figure
          value={stats.overall ? `${Math.round(stats.overall.ratio * 100)}%` : '—'}
          label={t('progress.completion')}
        />
      </View>
      <View style={styles.figures}>
        <Figure
          value={stats.week ? `${stats.week.completed}/${stats.week.scheduled}` : '—'}
          label={t('progress.thisWeek')}
        />
        <Figure
          value={stats.month ? `${stats.month.completed}/${stats.month.scheduled}` : '—'}
          label={t('progress.thisMonth')}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.monthNav}>
          <IconButton
            icon={ChevronLeft}
            accessibilityLabel={t('calendar.previous')}
            onPress={() => setMonth(addMonths(month, -1))}
            testID="habit-month-prev"
          />
          <Text variant="title" align="center" style={styles.flex}>
            {formatDay(`${month.slice(0, 7)}-01`, { month: 'long', year: 'numeric' })}
          </Text>
          <IconButton
            icon={ChevronRight}
            accessibilityLabel={t('calendar.next')}
            onPress={() => setMonth(addMonths(month, 1))}
            disabled={month.slice(0, 7) >= today.slice(0, 7)}
            testID="habit-month-next"
          />
        </View>
        <View style={styles.weekRow}>
          {weekdayOrder(weekStart).map((d) => (
            <Text
              key={d}
              variant="micro"
              color="textSecondary"
              align="center"
              style={styles.cellBox}>
              {weekdayName(d, 'narrow')}
            </Text>
          ))}
        </View>
        {grid.map((week) => (
          <View key={week[0].day} style={styles.weekRow}>
            {week.map((cell) => (
              <HeatDay key={cell.day} cell={cell} today={today} onPress={pressDay} />
            ))}
          </View>
        ))}
        <Text variant="caption" color="textSecondary">
          {t('progress.heatmapLegend')}
        </Text>
      </View>

      {history.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('progress.history')} />
          {history.map((l) => (
            <View key={l.logDate} style={styles.row}>
              <Text variant="label" style={styles.flex}>
                {formatDay(l.logDate, { weekday: 'short', day: 'numeric', month: 'short' })}
              </Text>
              <Text variant="label" color="textSecondary">
                {quantityText(habit, l.quantity)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text variant="diary" align="center" color="textSecondary">
        {encouragement}
      </Text>

      <View style={styles.actions}>
        {habit.archivedAt ? (
          <Button
            label={t('progress.unarchive')}
            variant="secondary"
            onPress={() => repos.habits.unarchive(id)}
            testID="habit-unarchive"
          />
        ) : (
          <>
            <Button
              label={paused ? t('progress.resume') : t('progress.pause')}
              variant="secondary"
              onPress={() => {
                if (paused) repos.habitPauses.resume(id, today);
                else {
                  repos.habitPauses.pause(id, pauseStartDay(habit, logs, today));
                  toast({ message: t('progress.pausedToast') });
                }
              }}
              testID="habit-pause"
            />
            <Button
              label={t('studio.archive')}
              variant="secondary"
              onPress={() => {
                repos.habits.archive(id);
                toast({
                  message: t('progress.habitArchived'),
                  onUndo: () => repos.habits.unarchive(id),
                });
              }}
              testID="habit-archive"
            />
          </>
        )}
      </View>
      <Button
        label={t('progress.deleteHabit')}
        variant="destructive"
        onPress={() => {
          repos.habits.remove(id);
          toast({ message: t('progress.habitDeleted'), onUndo: () => repos.habits.restore(id) });
          if (router.canGoBack()) router.back();
        }}
        style={styles.center}
        testID="habit-delete"
      />

      <HabitLogSheet
        habit={logging ? habit : null}
        initial={logging?.initial ?? 0}
        dayLabel={
          logging && logging.day !== today
            ? formatDay(logging.day, { weekday: 'long', day: 'numeric', month: 'long' })
            : undefined
        }
        onClose={() => setLogging(null)}
        onSave={(h, quantity) => {
          if (!logging) return;
          if (quantity > 0) repos.habitLogs.set({ habitId: h.id, logDate: logging.day, quantity });
          else repos.habitLogs.clear(h.id, logging.day);
          setLogging(null);
        }}
      />
    </Screen>
  );
}

function HeatDay({
  cell,
  today,
  onPress,
}: {
  cell: HeatCell;
  today: string;
  onPress: (cell: HeatCell) => void;
}) {
  const styles = useStyles();
  const interactive = cell.state !== 'future' && cell.state !== 'before';
  return (
    <Pressable
      disabled={!interactive}
      onPress={() => onPress(cell)}
      accessibilityRole={interactive ? 'button' : 'text'}
      accessibilityLabel={`${formatDay(cell.day, { day: 'numeric', month: 'long' })}, ${t(`progress.heat.${cell.state}`)}`}
      testID={`heat-${cell.day}`}
      style={styles.cellBox}>
      <View
        style={[
          styles.heat,
          cell.level === 1 && styles.heat1,
          cell.level === 2 && styles.heat2,
          cell.level === 3 && styles.heat3,
          (cell.state === 'future' || cell.state === 'rest' || cell.state === 'paused') &&
            styles.heatDashed,
          cell.state === 'before' && styles.heatBefore,
          cell.day === today && styles.heatToday,
          (!cell.inMonth || cell.state === 'before') && styles.outside,
        ]}>
        <Text variant="micro" color={cell.level === 3 ? 'onPrimary' : 'textSecondary'}>
          {Number(cell.day.slice(8))}
        </Text>
      </View>
    </Pressable>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="title">{value}</Text>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  head: { gap: t.spacing.xxs },
  figures: {
    flexDirection: 'row',
    gap: t.spacing.md,
    paddingVertical: t.spacing.xs,
    borderTopWidth: t.borderWidth.hairline,
    borderTopColor: t.colors.border,
  },
  figure: { flex: 1, gap: 2 },
  section: { gap: t.spacing.xs },
  monthNav: { flexDirection: 'row', alignItems: 'center' },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  cellBox: { flex: 1, alignItems: 'center', paddingVertical: 2, minHeight: 40 },
  heat: {
    width: '90%',
    aspectRatio: 1,
    maxWidth: 44,
    borderRadius: t.radius.sm,
    borderWidth: t.borderWidth.thin,
    // Android keeps a previous 'dashed' unless the base style names the border style.
    borderStyle: 'solid',
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heat1: { backgroundColor: t.colors.surfaceAlt, borderColor: t.colors.sage },
  heat2: { backgroundColor: t.colors.sage, borderColor: t.colors.sage },
  heat3: { backgroundColor: t.colors.sageDeep, borderColor: t.colors.sageDeep },
  heatDashed: { borderStyle: 'dashed' },
  heatBefore: { borderColor: 'transparent' },
  heatToday: { borderColor: t.colors.primary, borderWidth: 1.5 },
  outside: { opacity: 0.35 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  actions: { flexDirection: 'row', gap: t.spacing.sm, justifyContent: 'center' },
  center: { alignSelf: 'center' },
}));
