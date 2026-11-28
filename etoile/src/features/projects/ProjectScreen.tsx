import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  Button,
  Checkbox,
  EmptyState,
  EntityMarker,
  IconButton,
  ProgressBar,
  ProgressRing,
  ReorderableList,
  SectionHeader,
  SectionTabs,
  SegmentedControl,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Task } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import { diffDays, localDay } from '@/domain/dates';
import { preview } from '@/domain/markdown';
import {
  groupByStatus,
  KANBAN_COLUMNS,
  projectProgress,
  type KanbanColumn,
} from '@/domain/projects';
import { changedSortOrders, moveItem } from '@/domain/tasks';
import { AttachmentStrip } from '@/features/attachments/AttachmentStrip';
import { formatDay } from '@/features/calendar/dateFormat';
import { habitColour } from '@/features/habits/appearance';
import { createTodayActions } from '@/features/today/actions';
import { TaskRow } from '@/features/today/sections';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

type Section = 'overview' | 'tasks' | 'milestones' | 'notes' | 'files';

const DARK_FILLS = new Set(['rosewood', 'primary', 'text']);

/**
 * Project workspace (SPEC §12.1, approved designs 11-project-workspace, 12-project-board):
 * overview, tasks (list or simple board by status), milestones, notes and files. Tasks are ordinary
 * task rows with this project's id.
 */
export function ProjectScreen({ id }: { id: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const [section, setSection] = useState<Section>('overview');
  const [board, setBoard] = useState(false);
  const [milestone, setMilestone] = useState('');
  const today = localDay(new Date());

  const data = useRepoQuery(
    ['projects', 'tasks', 'project_milestones', 'notes', 'categories'],
    (r) => {
      const project = r.projects.get(id);
      if (!project) return null;
      const tasks = r.projects.tasks(id).filter((x) => x.status !== 'cancelled');
      const milestones = r.milestones.list(id);
      return {
        project,
        tasks,
        milestones,
        notes: r.notes.list({ projectId: id }),
        category: project.categoryId
          ? r.categories.list('project').find((c) => c.id === project.categoryId)
          : undefined,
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
      <Screen header={<TopBar />} testID="screen-project">
        <EmptyState title={t('studio.projectMissing')} />
      </Screen>
    );
  }
  const { project, tasks, milestones, notes, category } = data;
  const progress = projectProgress(project.progressMethod, tasks, milestones);
  const colour = habitColour(project.color ?? 'rosewood');
  const onCover = DARK_FILLS.has(colour) ? 'bg' : 'text';
  const daysLeft = project.deadline ? diffDays(today, project.deadline) : null;
  const addTask = () =>
    router.push({
      pathname: '/create/[kind]',
      params: { kind: 'task', date: 'inbox', projectId: id },
    });

  const deadlineText = project.deadline
    ? `${formatDay(project.deadline, { day: 'numeric', month: 'short' })} · ${
        daysLeft! >= 0 ? t('studio.daysLeft', { count: daysLeft! }) : t('studio.overdue')
      }`
    : t('studio.noDeadline');

  const taskList = (
    <ReorderableList
      items={tasks}
      keyOf={(x) => x.id}
      onReorder={(from, to) =>
        repos.tasks.setSortOrders(changedSortOrders(moveItem(tasks, from, to)))
      }
      renderItem={(task: Task) => (
        <TaskRow task={task} onToggle={actions.setTaskDone} testID={`project-task-${task.id}`} />
      )}
      testID="project-tasks"
    />
  );

  return (
    <Screen
      header={
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <TopBar title={t('studio.projects')} />
          </View>
          <Button
            label={t('events.edit')}
            variant="ghost"
            onPress={() => router.push({ pathname: '/project/[id]/edit', params: { id } })}
            testID="project-edit"
          />
        </View>
      }
      testID="screen-project">
      <View style={[styles.cover, { backgroundColor: theme.colors[colour] }]}>
        {category ? (
          <Text variant="eyebrow" color={onCover}>
            {category.name}
          </Text>
        ) : null}
        <Text variant="display" color={onCover} accessibilityRole="header">
          {project.name}
        </Text>
      </View>

      <View style={styles.facts}>
        <View style={styles.fact}>
          <Text variant="eyebrow" color="textSecondary">
            {t('tasks.status')}
          </Text>
          <Text variant="label">{t(`studio.status.${project.status}`)}</Text>
        </View>
        <View style={styles.fact}>
          <Text variant="eyebrow" color="textSecondary">
            {t('studio.deadline')}
          </Text>
          <View style={styles.inline}>
            {project.deadline ? <EntityMarker kind="projectDeadline" size={9} /> : null}
            <Text variant="label" color={daysLeft !== null && daysLeft < 0 ? 'error' : 'text'}>
              {deadlineText}
            </Text>
          </View>
        </View>
        <View style={styles.fact}>
          <Text variant="eyebrow" color="textSecondary">
            {t('studio.progress')}
          </Text>
          {progress ? (
            <ProgressBar
              value={progress.ratio}
              accessibilityLabel={t('a11y.progress', {
                done: progress.done,
                total: progress.total,
              })}
            />
          ) : (
            <Text variant="caption" color="textSecondary">
              {t(
                project.progressMethod === 'tasks' ? 'studio.noTasksYet' : 'studio.noMilestonesYet',
              )}
            </Text>
          )}
        </View>
      </View>

      <SectionTabs<Section>
        tabs={(['overview', 'tasks', 'milestones', 'notes', 'files'] as const).map((s) => ({
          value: s,
          label: t(`studio.projectTabs.${s}`),
        }))}
        value={section}
        onChange={setSection}
        accessibilityLabel={t('studio.projectSections')}
        testID="project-sections"
      />

      {section === 'overview' ? (
        <View style={styles.block}>
          <View style={styles.inline}>
            {progress ? (
              <ProgressRing done={progress.done} total={progress.total} size={56} />
            ) : null}
            <Text variant="label" color="textSecondary" style={styles.flex}>
              {progress
                ? t('a11y.progress', { done: progress.done, total: progress.total })
                : t(
                    project.progressMethod === 'tasks'
                      ? 'studio.noTasksYet'
                      : 'studio.noMilestonesYet',
                  )}
            </Text>
          </View>
          <SectionHeader title={t('studio.nextTasks')} />
          {tasks
            .filter((x) => x.status !== 'completed')
            .slice(0, 3)
            .map((task) => (
              <TaskRow key={task.id} task={task} onToggle={actions.setTaskDone} />
            ))}
          {!tasks.some((x) => x.status !== 'completed') ? (
            <Text variant="label" color="textSecondary">
              {t('studio.noOpenTasks')}
            </Text>
          ) : null}
          {project.description ? (
            <>
              <SectionHeader title={t('forms.task.description')} />
              <Text variant="body">{project.description}</Text>
            </>
          ) : null}
          <Button
            label={t('studio.deleteProject')}
            variant="destructive"
            onPress={() => {
              repos.projects.remove(id);
              toast({
                message: t('studio.projectDeleted'),
                onUndo: () => repos.projects.restore(id),
              });
              if (router.canGoBack()) router.back();
            }}
            style={styles.center}
            testID="project-delete"
          />
        </View>
      ) : null}

      {section === 'tasks' ? (
        <View style={styles.block}>
          <SegmentedControl<'list' | 'board'>
            segments={[
              { value: 'list', label: t('studio.list') },
              { value: 'board', label: t('studio.board') },
            ]}
            value={board ? 'board' : 'list'}
            onChange={(v) => setBoard(v === 'board')}
            accessibilityLabel={t('studio.taskView')}
            testID="project-task-view"
          />
          {board ? (
            <Board
              tasks={tasks}
              onMove={(task, status) => repos.tasks.setStatus(task.id, status)}
            />
          ) : (
            taskList
          )}
          {!tasks.length ? (
            <Text variant="label" color="textSecondary">
              {t('studio.noTasksYet')}
            </Text>
          ) : null}
          <Button
            label={t('studio.addTask')}
            variant="secondary"
            onPress={addTask}
            style={styles.start}
            testID="project-add-task"
          />
        </View>
      ) : null}

      {section === 'milestones' ? (
        <View style={styles.block}>
          {milestones.map((m) => (
            <View key={m.id} style={styles.milestone}>
              <View style={styles.flex}>
                <Checkbox
                  checked={!!m.completedAt}
                  onChange={(done) => repos.milestones.setDone(m.id, done)}
                  label={m.title}
                  shape="round"
                  testID={`milestone-${m.id}`}
                />
              </View>
              <IconButton
                icon={X}
                accessibilityLabel={t('tasks.removeSubtask', { title: m.title })}
                onPress={() => {
                  repos.milestones.remove(m.id);
                  toast({
                    message: t('studio.milestoneRemoved'),
                    onUndo: () => repos.milestones.restore(m.id),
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
              repos.milestones.add({
                projectId: id,
                title: milestone,
                sortOrder: milestones.length,
              });
              setMilestone('');
            }}
            returnKeyType="done"
            submitBehavior="submit"
            maxLength={300}
            testID="milestone-new"
          />
        </View>
      ) : null}

      {section === 'notes' ? (
        <View style={styles.block}>
          {notes.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => router.push({ pathname: '/note/[id]', params: { id: n.id } })}
              accessibilityRole="button"
              style={({ pressed }) => [styles.noteRow, pressed && styles.pressed]}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {n.title || t('studio.untitled')}
              </Text>
              <Text variant="caption" color="textSecondary" numberOfLines={2}>
                {preview(n.bodyMd)}
              </Text>
            </Pressable>
          ))}
          <Button
            label={t('studio.newNote')}
            variant="secondary"
            onPress={() => {
              const note = repos.notes.create({ projectId: id });
              router.push({ pathname: '/note/[id]', params: { id: note.id } });
            }}
            style={styles.start}
            testID="project-new-note"
          />
        </View>
      ) : null}

      {section === 'files' ? (
        <AttachmentStrip entityType="project" entityId={id} testID="project-files" />
      ) : null}
    </Screen>
  );
}

/** Simple board (SPEC §12.1): columns by status; ‹ › moves a card to the neighbouring column. */
function Board({
  tasks,
  onMove,
}: {
  tasks: Task[];
  onMove: (task: Task, status: KanbanColumn) => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const columns = groupByStatus(tasks);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.board}
      testID="project-board">
      {KANBAN_COLUMNS.map((col, ci) => (
        <View key={col} style={styles.column}>
          <Text variant="eyebrow" color="textSecondary">
            {t(`tasks.statuses.${col}`)} · {columns[col].length}
          </Text>
          {columns[col].map((task) => (
            <Pressable
              key={task.id}
              onPress={() => router.push({ pathname: '/task/[id]', params: { id: task.id } })}
              accessibilityRole="button"
              style={styles.card}
              testID={`board-card-${task.id}`}>
              <Text variant="label" numberOfLines={3} style={col === 'completed' && styles.struck}>
                {task.title}
              </Text>
              <View style={styles.cardActions}>
                {ci > 0 ? (
                  <IconButton
                    icon={ChevronLeft}
                    accessibilityLabel={t('studio.moveTo', {
                      column: t(`tasks.statuses.${KANBAN_COLUMNS[ci - 1]}`),
                    })}
                    onPress={() => onMove(task, KANBAN_COLUMNS[ci - 1])}
                    size={40}
                  />
                ) : (
                  <View />
                )}
                {ci < KANBAN_COLUMNS.length - 1 ? (
                  <IconButton
                    icon={ChevronRight}
                    accessibilityLabel={t('studio.moveTo', {
                      column: t(`tasks.statuses.${KANBAN_COLUMNS[ci + 1]}`),
                    })}
                    onPress={() => onMove(task, KANBAN_COLUMNS[ci + 1])}
                    size={40}
                    testID={`board-next-${task.id}`}
                  />
                ) : null}
              </View>
            </Pressable>
          ))}
          {!columns[col].length ? (
            <View style={[styles.card, styles.emptyCard, { borderColor: theme.colors.border }]} />
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  cover: {
    borderRadius: t.radius.md,
    padding: t.spacing.lg,
    gap: t.spacing.xs,
    minHeight: 140,
    justifyContent: 'flex-end',
  },
  facts: { flexDirection: 'row', gap: t.spacing.md },
  fact: { flex: 1, gap: t.spacing.xxs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs },
  block: { gap: t.spacing.sm },
  center: { alignSelf: 'center', marginTop: t.spacing.lg },
  start: { alignSelf: 'flex-start' },
  milestone: { flexDirection: 'row', alignItems: 'center' },
  noteRow: {
    gap: 2,
    paddingVertical: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  board: { gap: t.spacing.sm, paddingVertical: t.spacing.xs },
  column: { width: 220, gap: t.spacing.xs },
  card: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.md,
    borderWidth: t.borderWidth.hairline,
    borderColor: t.colors.border,
    padding: t.spacing.sm,
    gap: t.spacing.xs,
  },
  emptyCard: { borderStyle: 'dashed', minHeight: 60, backgroundColor: 'transparent' },
  cardActions: { flexDirection: 'row', justifyContent: 'space-between' },
  struck: { textDecorationLine: 'line-through' },
}));
