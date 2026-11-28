import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { Button, Chip, DateField, ReorderableList, Text, useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Task } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import { addDays, localDay } from '@/domain/dates';
import { changedSortOrders, moveItem } from '@/domain/tasks';
import { createTodayActions } from '@/features/today/actions';
import { TaskRow } from '@/features/today/sections';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { useReschedule } from './TaskDetailsScreen';

/**
 * Inbox (SPEC §11.3, approved designs 08-inbox / 08-inbox-empty): tasks without a date, in manual
 * order (long-press to drag). Tap a task to open it; "Plan" schedules it for today, tomorrow or a
 * picked day.
 */
export function InboxScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const reschedule = useReschedule();
  const [planning, setPlanning] = useState<string | null>(null);
  const tasks = useRepoQuery(
    ['tasks'],
    (r) => r.tasks.listInbox().filter((x) => x.status !== 'cancelled'),
    [],
  );
  const today = localDay(new Date());
  const actions = useMemo(
    () =>
      createTodayActions({
        repos,
        toast,
        day: today,
        feedback: {
          success: () =>
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
          selection: () => Haptics.selectionAsync().catch(() => {}),
        },
      }),
    [repos, toast, today],
  );

  return (
    <Screen header={<TopBar title={t('tabs.today')} />} testID="screen-inbox">
      <View style={styles.head}>
        <Text variant="display" accessibilityRole="header">
          {t('inbox.title')}
          {tasks.length ? (
            <Text variant="label" color="textSecondary">{`  (${tasks.length})`}</Text>
          ) : null}
        </Text>
        <Text variant="label" color="textSecondary">
          {t('inbox.body')}
        </Text>
      </View>

      {tasks.length === 0 ? (
        <View style={styles.empty} testID="inbox-empty">
          <Text variant="title" align="center">
            {t('inbox.emptyTitle')}
          </Text>
          <Text variant="body" color="textSecondary" align="center">
            {t('inbox.emptyBody')}
          </Text>
        </View>
      ) : (
        <ReorderableList
          items={tasks}
          keyOf={(task) => task.id}
          onReorder={(from, to) =>
            repos.tasks.setSortOrders(changedSortOrders(moveItem(tasks, from, to)))
          }
          renderItem={(task: Task) => (
            <View style={styles.item}>
              <Pressable
                onPress={() => router.push({ pathname: '/task/[id]', params: { id: task.id } })}
                accessibilityHint={t('inbox.openHint')}>
                <TaskRow
                  task={task}
                  onToggle={actions.setTaskDone}
                  trailing={undefined}
                  testID={`inbox-task-${task.id}`}
                />
              </Pressable>
              {planning === task.id ? (
                <View style={styles.plan}>
                  <Chip
                    label={t('forms.task.today')}
                    onPress={() => {
                      setPlanning(null);
                      reschedule(task, today);
                    }}
                    testID={`inbox-today-${task.id}`}
                  />
                  <Chip
                    label={t('forms.task.tomorrow')}
                    onPress={() => {
                      setPlanning(null);
                      reschedule(task, addDays(today, 1));
                    }}
                  />
                  <DateField
                    label={t('forms.task.pickDate')}
                    value={null}
                    onChange={(d) => {
                      setPlanning(null);
                      reschedule(task, localDay(d));
                    }}
                  />
                </View>
              ) : (
                <Button
                  label={t('inbox.plan')}
                  variant="ghost"
                  onPress={() => setPlanning(task.id)}
                  style={styles.planButton}
                  testID={`inbox-plan-${task.id}`}
                />
              )}
            </View>
          )}
          testID="inbox-list"
        />
      )}

      <Button
        label={t('inbox.add')}
        variant="ghost"
        icon={<Plus size={theme.iconSize.sm} color={theme.colors.primary} />}
        onPress={() =>
          router.push({ pathname: '/create/[kind]', params: { kind: 'task', date: 'inbox' } })
        }
        style={styles.start}
        testID="inbox-add"
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  head: { gap: t.spacing.xxs },
  empty: { gap: t.spacing.sm, paddingVertical: t.spacing.xxl },
  item: {
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
    paddingBottom: t.spacing.xxs,
  },
  plan: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.spacing.xs },
  planButton: { alignSelf: 'flex-end' },
  start: { alignSelf: 'flex-start' },
}));
