import { router } from 'expo-router';
import { Minus, Plus, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  BottomSheet,
  Button,
  Checkbox,
  EmptyState,
  IconButton,
  ProgressBar,
  SectionHeader,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { useRepoQuery } from '@/db/useRepoQuery';
import { diffDays, localDay } from '@/domain/dates';
import { goalProgress } from '@/domain/goals';
import { linkedSavingsRatio } from '@/features/goals/savingsLink';
import { longDate } from '@/features/calendar/dateFormat';
import { createTodayActions } from '@/features/today/actions';
import { TaskRow } from '@/features/today/sections';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

/**
 * Goal details (SPEC §13.1, approved design 18-goal-details): motivation, calm progress (no badges
 * or confetti), update progress for manual / numeric goals, milestones, linked tasks, complete /
 * reopen / archive / delete.
 */
export function GoalScreen({ id }: { id: string }) {
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const today = localDay(new Date());
  const [milestone, setMilestone] = useState('');
  const [linking, setLinking] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const data = useRepoQuery(
    ['goals', 'goal_milestones', 'savings_goals', 'savings_entries', 'tasks'],
    (r) => {
      const goal = r.goals.get(id);
      if (!goal) return null;
      const milestones = r.goalMilestones.list(id);
      return {
        goal,
        milestones,
        tasks: r.goals.tasks(id).filter((x) => x.status !== 'cancelled'),
        linkable: r.goals.linkableTasks(),
        ratio: goalProgress(goal, milestones, linkedSavingsRatio(r, goal)),
      };
    },
    [id],
  );
  const actions = useMemo(
    () =>
      createTodayActions({
        repos,
        toast,
        day: today,
        feedback: { success: () => {}, selection: () => {} },
      }),
    [repos, toast, today],
  );

  if (!data) {
    return (
      <Screen header={<TopBar />} testID="screen-goal">
        <EmptyState title={t('progress.goalMissing')} />
      </Screen>
    );
  }
  const { goal, milestones, tasks, linkable, ratio } = data;
  const daysLeft = goal.targetDate ? diffDays(today, goal.targetDate) : null;
  const doneMilestones = milestones.filter((m) => m.completedAt).length;
  const detail = goal.savingsGoalId
    ? t('progress.fromSavings')
    : goal.progressMethod === 'milestones'
      ? t('progress.milestonesOf', { done: doneMilestones, total: milestones.length })
      : goal.progressMethod === 'numeric'
        ? `${goal.currentValue ?? 0} / ${goal.targetValue ?? '—'}${goal.unit ? ` ${goal.unit}` : ''}`
        : '';

  return (
    <Screen
      header={
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <TopBar title={t('progress.goals')} />
          </View>
          <Button
            label={t('events.edit')}
            variant="ghost"
            onPress={() => router.push({ pathname: '/goal/[id]/edit', params: { id } })}
            testID="goal-edit"
          />
        </View>
      }
      testID="screen-goal">
      <View style={styles.head}>
        <Text variant="eyebrow" color="primary">
          {t(`progress.categories.${goal.category}`)}
        </Text>
        <Text variant="headline" accessibilityRole="header">
          {goal.name}
        </Text>
        {goal.targetDate ? (
          <Text
            variant="label"
            color={daysLeft! < 0 && goal.status === 'active' ? 'error' : 'textSecondary'}>
            {longDate(goal.targetDate)}
            {goal.status === 'active'
              ? ` · ${daysLeft! >= 0 ? t('studio.daysLeft', { count: daysLeft! }) : t('studio.overdue')}`
              : ''}
          </Text>
        ) : null}
        {goal.status !== 'active' ? (
          <Text variant="label" color="sageDeep">
            ✓ {t(goal.status === 'completed' ? 'progress.completed' : 'progress.archived')}
          </Text>
        ) : null}
      </View>
      {goal.motivation ? (
        <Text variant="diary" style={styles.quote}>
          “{goal.motivation}”
        </Text>
      ) : null}

      <View style={styles.progress}>
        <View style={styles.progressHead}>
          <Text variant="headline">{ratio !== null ? `${Math.round(ratio * 100)}%` : '—'}</Text>
          <Text variant="caption" color="textSecondary">
            {ratio === null ? t('progress.noProgressYet') : detail}
          </Text>
        </View>
        {ratio !== null ? (
          <ProgressBar value={ratio} accessibilityLabel={`${Math.round(ratio * 100)}%`} />
        ) : null}
        {goal.progressMethod === 'manual' && goal.status === 'active' && !goal.savingsGoalId ? (
          <View style={styles.stepper}>
            <IconButton
              icon={Minus}
              variant="outline"
              accessibilityLabel={t('habitLog.decrease')}
              onPress={() =>
                repos.goals.setProgress(id, {
                  manualPercent: Math.max(0, (goal.manualPercent ?? 0) - 10),
                })
              }
              testID="goal-minus"
            />
            <Text variant="label" style={styles.flex} align="center">
              {t('progress.updateBy10')}
            </Text>
            <IconButton
              icon={Plus}
              variant="outline"
              accessibilityLabel={t('habitLog.increase')}
              onPress={() =>
                repos.goals.setProgress(id, {
                  manualPercent: Math.min(100, (goal.manualPercent ?? 0) + 10),
                })
              }
              testID="goal-plus"
            />
          </View>
        ) : null}
        {goal.progressMethod === 'numeric' && goal.status === 'active' && !goal.savingsGoalId ? (
          <TextField
            label={t('progress.currentValue', { unit: goal.unit ?? '' })}
            value={current ?? String(goal.currentValue ?? 0)}
            onChangeText={(v) => setCurrent(v.replace(/[^0-9.,]/g, ''))}
            onBlur={() => {
              if (current === null) return;
              const value = Number(current.replace(',', '.'));
              if (Number.isFinite(value) && value >= 0)
                repos.goals.setProgress(id, { currentValue: value });
              setCurrent(null);
            }}
            keyboardType="decimal-pad"
            testID="goal-current"
          />
        ) : null}
      </View>

      <View style={styles.section}>
        <SectionHeader
          title={t('studio.projectTabs.milestones')}
          meta={milestones.length ? `${doneMilestones}/${milestones.length}` : undefined}
        />
        {milestones.map((m) => (
          <View key={m.id} style={styles.row}>
            <View style={styles.flex}>
              <Checkbox
                checked={!!m.completedAt}
                onChange={(done) => repos.goalMilestones.setDone(m.id, done)}
                label={m.title}
                shape="round"
                testID={`goal-milestone-${m.id}`}
              />
            </View>
            <IconButton
              icon={X}
              accessibilityLabel={t('tasks.removeSubtask', { title: m.title })}
              onPress={() => {
                repos.goalMilestones.remove(m.id);
                toast({
                  message: t('studio.milestoneRemoved'),
                  onUndo: () => repos.goalMilestones.restore(m.id),
                });
              }}
            />
          </View>
        ))}
        <TextField
          label={t('studio.addMilestone')}
          value={milestone}
          onChangeText={setMilestone}
          onSubmitEditing={() => {
            if (!milestone.trim()) return;
            repos.goalMilestones.add({
              goalId: id,
              title: milestone,
              sortOrder: milestones.length,
            });
            setMilestone('');
          }}
          returnKeyType="done"
          submitBehavior="submit"
          maxLength={300}
          testID="goal-milestone-new"
        />
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('progress.relatedTasks')} />
        {tasks.map((task) => (
          <View key={task.id} style={styles.row}>
            <View style={styles.flex}>
              <TaskRow task={task} onToggle={actions.setTaskDone} />
            </View>
            <IconButton
              icon={X}
              accessibilityLabel={t('progress.unlinkTask', { title: task.title })}
              onPress={() => repos.goals.unlinkTask(task.id)}
            />
          </View>
        ))}
        <Button
          label={t('progress.linkTask')}
          variant="secondary"
          onPress={() => setLinking(true)}
          style={styles.start}
          testID="goal-link-task"
        />
      </View>

      <View style={styles.actions}>
        {goal.status === 'active' ? (
          <Button
            label={t('progress.markCompleted')}
            onPress={() => {
              repos.goals.complete(id);
              toast({ message: t('progress.goalCompleted'), onUndo: () => repos.goals.reopen(id) });
            }}
            testID="goal-complete"
          />
        ) : (
          <Button
            label={t('progress.reopen')}
            variant="secondary"
            onPress={() => repos.goals.reopen(id)}
            testID="goal-reopen"
          />
        )}
        {goal.status === 'active' ? (
          <Button
            label={t('studio.archive')}
            variant="secondary"
            onPress={() => repos.goals.archive(id)}
            testID="goal-archive"
          />
        ) : null}
      </View>
      <Button
        label={t('progress.deleteGoal')}
        variant="destructive"
        onPress={() => {
          repos.goals.remove(id);
          toast({ message: t('progress.goalDeleted'), onUndo: () => repos.goals.restore(id) });
          if (router.canGoBack()) router.back();
        }}
        style={styles.center}
        testID="goal-delete"
      />

      <BottomSheet open={linking} onClose={() => setLinking(false)} title={t('progress.linkTask')}>
        <View style={styles.sheet}>
          {linkable.length === 0 ? (
            <Text variant="label" color="textSecondary">
              {t('progress.noLinkableTasks')}
            </Text>
          ) : (
            linkable.slice(0, 20).map((task) => (
              <Pressable
                key={task.id}
                onPress={() => {
                  repos.goals.linkTask(id, task.id);
                  setLinking(false);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.pick, pressed && styles.pressed]}>
                <Text variant="body" numberOfLines={1}>
                  {task.title}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      </BottomSheet>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  head: { gap: t.spacing.xxs },
  quote: {
    borderLeftWidth: t.borderWidth.accent,
    borderLeftColor: t.colors.rosewood,
    paddingLeft: t.spacing.sm,
  },
  progress: { gap: t.spacing.xs },
  progressHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  section: { gap: t.spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center' },
  start: { alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', gap: t.spacing.sm, flexWrap: 'wrap' },
  center: { alignSelf: 'center' },
  sheet: { gap: t.spacing.xxs, paddingBottom: t.spacing.sm },
  pick: {
    minHeight: t.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: t.spacing.xs,
    borderRadius: t.radius.md,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
}));
