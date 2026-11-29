import { router } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import {
  Button,
  EmptyState,
  ProgressBar,
  SectionHeader,
  SectionTabs,
  Switch,
  Text,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import { useRepoQuery } from '@/db/useRepoQuery';
import { addDays, diffDays, localDay } from '@/domain/dates';
import { goalProgress } from '@/domain/goals';
import { linkedSavingsRatio } from '@/features/goals/savingsLink';
import { habitStats, weekCells } from '@/domain/habitStats';
import { periodRange } from '@/domain/reviews';
import { formatDay, weekdayName } from '@/features/calendar/dateFormat';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { FinanceOverview } from '@/features/finance/FinanceOverview';

import { ReviewView } from './ReviewView';
import { SectionGate } from '@/features/lock/LockProvider';

type Section = 'overview' | 'goals' | 'habits' | 'finance' | 'reviews';

const openGoal = (id: string) => router.push({ pathname: '/goal/[id]', params: { id } });
const openHabit = (id: string) => router.push({ pathname: '/habit/[id]', params: { id } });

/** Progress (SPEC §13, approved designs 17–21): overview, goals, habits, finance (Phase 5), reviews. */
export function ProgressScreen() {
  const [section, setSection] = useState<Section>('overview');
  return (
    <Screen header={<AppHeader />} testID="screen-progress">
      <Text variant="display" accessibilityRole="header">
        {t('screens.progress.overviewTitle')}
      </Text>
      <SectionTabs<Section>
        tabs={(['overview', 'goals', 'habits', 'finance', 'reviews'] as const).map((value) => ({
          value,
          label: t(`screens.progress.${value}`),
        }))}
        value={section}
        onChange={setSection}
        accessibilityLabel={t('screens.progress.sections')}
        testID="screen-progress-sections"
      />
      {section === 'overview' ? <Overview onOpenReviews={() => setSection('reviews')} /> : null}
      {section === 'goals' ? <Goals /> : null}
      {section === 'habits' ? <Habits /> : null}
      {section === 'finance' ? (
        <SectionGate section="finance">
          <FinanceOverview />
        </SectionGate>
      ) : null}
      {section === 'reviews' ? <ReviewView /> : null}
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------- */

export function GoalRow({ id }: { id: string }) {
  const styles = useStyles();
  const today = localDay(new Date());
  const data = useRepoQuery(
    ['goals', 'goal_milestones', 'savings_goals', 'savings_entries'],
    (r) => {
      const goal = r.goals.get(id);
      if (!goal) return null;
      const milestones = r.goalMilestones.list(id);
      return {
        goal,
        milestones,
        ratio: goalProgress(goal, milestones, linkedSavingsRatio(r, goal)),
      };
    },
    [id],
  );
  if (!data) return null;
  const { goal, milestones, ratio } = data;
  const detail =
    goal.progressMethod === 'milestones'
      ? t('progress.milestonesOf', {
          done: milestones.filter((m) => m.completedAt).length,
          total: milestones.length,
        })
      : goal.progressMethod === 'numeric'
        ? `${goal.currentValue ?? 0} / ${goal.targetValue ?? '—'}${goal.unit ? ` ${goal.unit}` : ''}`
        : ratio !== null
          ? `${Math.round(ratio * 100)}%`
          : t('progress.noProgressYet');
  return (
    <Pressable
      onPress={() => openGoal(id)}
      accessibilityRole="button"
      testID={`goal-row-${id}`}
      style={({ pressed }) => [styles.goalRow, pressed && styles.pressed]}>
      <View style={styles.rowHead}>
        <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
          {goal.name}
        </Text>
        {goal.targetDate ? (
          <Text
            variant="caption"
            color={
              diffDays(today, goal.targetDate) < 0 && goal.status === 'active'
                ? 'error'
                : 'textSecondary'
            }>
            {formatDay(goal.targetDate, { day: 'numeric', month: 'short' })}
          </Text>
        ) : null}
      </View>
      {ratio !== null ? (
        <ProgressBar
          value={ratio}
          accessibilityLabel={`${goal.name}: ${Math.round(ratio * 100)}%`}
        />
      ) : null}
      <Text variant="caption" color="textSecondary">
        {goal.status === 'completed' ? `✓ ${t('progress.completed')} · ${detail}` : detail}
      </Text>
    </Pressable>
  );
}

function Overview({ onOpenReviews }: { onOpenReviews: () => void }) {
  const styles = useStyles();
  const preferences = usePreferences();
  const weekStart = preferences?.weekStart ?? 1;
  const today = localDay(new Date());
  const data = useRepoQuery(
    ['goals', 'goal_milestones', 'habits', 'habit_logs', 'habit_pauses', 'tasks'],
    (r) => {
      const habits = r.habits.listActive();
      const week = periodRange('week', today, weekStart);
      // Days of this week with how many scheduled habits were done (the overview strip).
      const strip = Array.from({ length: 7 }, (_, i) => {
        const day = addDays(week.from, i);
        let scheduled = 0;
        let done = 0;
        for (const h of habits) {
          const cells = weekCells(
            h,
            r.habitLogs.listForHabit(h.id, week.from, week.to),
            r.habitPauses.list(h.id),
            today,
            weekStart,
          );
          const c = cells[i];
          if (c.scheduled) scheduled++;
          if (c.done) done++;
        }
        return { day, scheduled, done };
      });
      const rates = habits.map(
        (h) =>
          habitStats(
            h,
            r.habitLogs.listForHabit(h.id, h.startDate, today),
            r.habitPauses.list(h.id),
            today,
            weekStart,
          ).week,
      );
      const completed = rates.reduce((a, x) => a + (x?.completed ?? 0), 0);
      const scheduled = rates.reduce((a, x) => a + (x?.scheduled ?? 0), 0);
      return {
        goals: r.goals.list().slice(0, 3),
        strip,
        weekRate: scheduled ? completed / scheduled : null,
        achievements: r.reviews
          .tasksCompletedBetween(
            new Date(Date.now() - 7 * 86_400_000).toISOString(),
            new Date().toISOString(),
          )
          .slice(-3)
          .reverse(),
        hasHabits: habits.length > 0,
      };
    },
    [today, weekStart],
  );
  const empty = !data.goals.length && !data.hasHabits && !data.achievements.length;
  return (
    <View style={styles.sections} testID="progress-overview">
      {empty ? (
        <EmptyState title={t('progress.emptyTitle')} body={t('progress.emptyBody')} />
      ) : null}
      {data.goals.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('progress.activeGoals')} />
          {data.goals.map((g) => (
            <GoalRow key={g.id} id={g.id} />
          ))}
        </View>
      ) : null}
      {data.hasHabits ? (
        <View style={styles.section}>
          <SectionHeader
            title={t('progress.thisWeeksHabits')}
            meta={
              data.weekRate !== null
                ? t('progress.percentThisWeek', { value: Math.round(data.weekRate * 100) })
                : undefined
            }
          />
          <View style={styles.strip}>
            {data.strip.map((d) => (
              <View key={d.day} style={styles.stripDay}>
                <Text variant="micro" color={d.day === today ? 'primary' : 'textSecondary'}>
                  {weekdayName(
                    Number(new Date(`${d.day}T00:00:00Z`).getUTCDay()),
                    'short',
                  ).toUpperCase()}
                </Text>
                <View
                  style={[
                    styles.dot,
                    d.scheduled > 0 && d.done >= d.scheduled
                      ? styles.dotDone
                      : d.done > 0
                        ? styles.dotPartial
                        : null,
                    d.scheduled === 0 && d.done === 0 && styles.dotIdle,
                    d.day === today && styles.dotToday,
                  ]}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {data.achievements.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('progress.recentAchievements')} />
          {data.achievements.map((task) => (
            <View key={task.id} style={styles.inline}>
              <Text variant="label" color="sageDeep">
                ✓
              </Text>
              <Text variant="label" style={styles.flex} numberOfLines={1}>
                {task.title}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Button
        label={t('progress.openWeeklyReview')}
        variant="secondary"
        onPress={onOpenReviews}
        style={styles.start}
        testID="progress-open-review"
      />
    </View>
  );
}

/* ------------------------------------------------------------------------------------------- */

function Goals() {
  const styles = useStyles();
  const [done, setDone] = useState(false);
  const goals = useRepoQuery(['goals'], (r) => r.goals.list(done ? 'done' : 'active'), [done]);
  return (
    <View style={styles.sections} testID="progress-goals">
      <Button
        label={t('progress.newGoal')}
        icon={<PlusIcon />}
        onPress={() => router.push({ pathname: '/create/[kind]', params: { kind: 'goal' } })}
        style={styles.start}
        testID="progress-new-goal"
      />
      {goals.length === 0 ? (
        <EmptyState
          title={done ? t('progress.noCompletedGoals') : t('progress.noGoalsTitle')}
          body={done ? undefined : t('progress.noGoalsBody')}
        />
      ) : (
        goals.map((g) => <GoalRow key={g.id} id={g.id} />)
      )}
      <Switch
        label={t('progress.showCompleted')}
        value={done}
        onValueChange={setDone}
        testID="goals-show-completed"
      />
    </View>
  );
}

/* ------------------------------------------------------------------------------------------- */

function Habits() {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const weekStart = preferences?.weekStart ?? 1;
  const today = localDay(new Date());
  const [archived, setArchived] = useState(false);
  const rows = useRepoQuery(
    ['habits', 'habit_logs', 'habit_pauses'],
    (r) =>
      (archived ? r.habits.listArchived() : r.habits.listActive()).map((h) => {
        const logs = r.habitLogs.listForHabit(h.id, h.startDate, today);
        const pauses = r.habitPauses.list(h.id);
        return {
          habit: h,
          cells: weekCells(h, logs, pauses, today, weekStart),
          logs,
          streak: habitStats(h, logs, pauses, today, weekStart).current,
          paused: r.habitPauses.isPaused(h.id),
        };
      }),
    [archived, today, weekStart],
  );
  const days = rows[0]?.cells.map((c) => c.day) ?? [];

  const toggle = (habitId: string, name: string, day: string, done: boolean) => {
    if (done) {
      repos.habitLogs.clear(habitId, day);
      toast({
        message: t('today.habitCleared', { name }),
        onUndo: () => repos.habitLogs.set({ habitId, logDate: day, quantity: 1 }),
      });
    } else {
      repos.habitLogs.set({ habitId, logDate: day, quantity: 1 });
    }
  };

  return (
    <View style={styles.sections} testID="progress-habits">
      {rows.length ? (
        <View>
          <View style={styles.gridHead}>
            <View style={styles.nameCol} />
            {days.map((d) => (
              <Text
                key={d}
                variant="micro"
                align="center"
                color={d === today ? 'primary' : 'textSecondary'}
                style={styles.cellCol}>
                {weekdayName(new Date(`${d}T00:00:00Z`).getUTCDay(), 'narrow')}
              </Text>
            ))}
            <Text
              variant="micro"
              color="textSecondary"
              style={styles.streakCol}
              align="right"
              numberOfLines={1}>
              {t('progress.streakShort')}
            </Text>
          </View>
          {rows.map(({ habit, cells, logs, streak, paused }) => (
            <View key={habit.id} style={styles.gridRow}>
              <Pressable
                onPress={() => openHabit(habit.id)}
                accessibilityRole="button"
                style={styles.nameCol}
                testID={`habit-row-${habit.id}`}>
                <Text variant="label" numberOfLines={2}>
                  {habit.name}
                </Text>
                {paused ? (
                  <Text variant="micro" color="textSecondary">
                    {t('progress.paused')}
                  </Text>
                ) : null}
              </Pressable>
              {cells.map((c) => {
                const log = logs.find((l) => l.logDate === c.day);
                const quantityHabit = habit.trackingType !== 'done';
                const partial = quantityHabit && !c.done && (log?.quantity ?? 0) > 0;
                const canToggle = !c.future && !c.before && !quantityHabit && !archived;
                return (
                  <Pressable
                    key={c.day}
                    disabled={!canToggle}
                    onPress={() => toggle(habit.id, habit.name, c.day, c.done)}
                    accessibilityRole={canToggle ? 'checkbox' : 'text'}
                    accessibilityState={canToggle ? { checked: c.done } : undefined}
                    accessibilityLabel={`${habit.name}, ${formatDay(c.day, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                    testID={`habit-cell-${habit.id}-${c.day}`}
                    style={styles.cellCol}>
                    <View
                      style={[
                        styles.cell,
                        c.done && styles.cellDone,
                        partial && styles.cellPartial,
                        !c.scheduled && !c.done && !c.before && styles.cellRest,
                        c.before && styles.cellBefore,
                        c.day === today && styles.cellToday,
                      ]}>
                      {c.done ? (
                        <Check size={14} color={theme.colors.text} strokeWidth={2.5} />
                      ) : null}
                      {partial ? (
                        <Text variant="micro" numberOfLines={1}>
                          {log?.quantity}
                        </Text>
                      ) : null}
                      {!c.scheduled && !c.done && !c.future && !c.before ? (
                        <Text variant="micro" color="textSecondary">
                          –
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
              <Text variant="caption" color="textSecondary" style={styles.streakCol} align="right">
                {streak > 0 ? streak : ''}
              </Text>
            </View>
          ))}
          <Text variant="caption" color="textSecondary" style={styles.legend}>
            {t('progress.habitLegend')}
          </Text>
        </View>
      ) : (
        <EmptyState title={archived ? t('progress.noArchivedHabits') : t('today.habitsEmpty')} />
      )}
      <Button
        label={t('progress.newHabit')}
        icon={<PlusIcon />}
        onPress={() => router.push({ pathname: '/create/[kind]', params: { kind: 'habit' } })}
        style={styles.start}
        testID="progress-new-habit"
      />
      <Switch
        label={t('progress.showArchivedHabits')}
        value={archived}
        onValueChange={setArchived}
      />
    </View>
  );
}

function PlusIcon() {
  const theme = useTheme();
  return <Plus size={theme.iconSize.sm} color={theme.colors.onPrimary} />;
}

const CELL = 30;

const useStyles = makeStyles((t) => ({
  sections: { gap: t.spacing.lg },
  section: { gap: t.spacing.xs },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, minHeight: 32 },
  goalRow: {
    gap: t.spacing.xxs,
    paddingVertical: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  strip: { flexDirection: 'row', justifyContent: 'space-between' },
  stripDay: { alignItems: 'center', gap: t.spacing.xxs, flex: 1 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.sage,
  },
  dotDone: { backgroundColor: t.colors.sageDeep, borderColor: t.colors.sageDeep },
  dotPartial: { backgroundColor: t.colors.sage },
  dotIdle: { borderColor: t.colors.border },
  dotToday: { width: 14, height: 14, borderColor: t.colors.primary },
  gridHead: { flexDirection: 'row', alignItems: 'center', paddingBottom: t.spacing.xs },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: t.touchTarget + 4,
    borderTopWidth: t.borderWidth.hairline,
    borderTopColor: t.colors.border,
  },
  nameCol: {
    flex: 1,
    minWidth: 80,
    paddingRight: t.spacing.xxs,
    justifyContent: 'center',
    minHeight: t.touchTarget,
  },
  cellCol: {
    width: CELL + 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: t.touchTarget,
  },
  streakCol: { width: 48 },
  cell: {
    width: CELL,
    height: CELL,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    // Android keeps a previous 'dashed' unless the base style names the border style.
    borderStyle: 'solid',
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellDone: { backgroundColor: t.colors.sage, borderColor: t.colors.sage },
  cellPartial: { backgroundColor: t.colors.surfaceAlt, borderColor: t.colors.sage },
  cellRest: { borderStyle: 'dashed' },
  cellBefore: { borderColor: 'transparent' },
  cellToday: { borderColor: t.colors.primary, borderWidth: 1.5 },
  legend: { paddingTop: t.spacing.sm },
}));
