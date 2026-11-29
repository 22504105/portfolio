import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import {
  Button,
  Chip,
  EmptyState,
  EntityMarker,
  ProgressBar,
  SearchField,
  SectionHeader,
  SectionTabs,
  Select,
  Switch,
  Text,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import type { ConvertTarget, Idea, NoteSort } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import { addDays, localDay } from '@/domain/dates';
import { preview } from '@/domain/markdown';
import { IDEA_TYPES, projectProgress, type IdeaType } from '@/domain/projects';
import { formatDay } from '@/features/calendar/dateFormat';
import { habitColour } from '@/features/habits/appearance';
import { MOODS } from '@/features/journal/JournalEntryScreen';
import { t } from '@/i18n';
import { useStudioStore, type StudioSection } from '@/stores/studio';
import { makeStyles, useTheme } from '@/theme';
import { SectionGate } from '@/features/lock/LockProvider';

const DARK_FILLS = new Set(['rosewood', 'primary', 'text']);

const openNote = (id: string) => router.push({ pathname: '/note/[id]', params: { id } });
const openEntry = (id: string) => router.push({ pathname: '/journal/[id]', params: { id } });
const openProject = (id: string) => router.push({ pathname: '/project/[id]', params: { id } });

/** Studio (SPEC §12, approved designs 10–16): overview, projects, notes, journal, ideas. */
export function StudioScreen() {
  const styles = useStyles();
  const { section, setSection } = useStudioStore();
  return (
    <Screen header={<AppHeader />} testID="screen-studio">
      <Text variant="display" accessibilityRole="header">
        {t('screens.studio.overviewTitle')}
      </Text>
      <SectionTabs<StudioSection>
        tabs={(['overview', 'projects', 'notes', 'journal', 'ideas'] as const).map((value) => ({
          value,
          label: t(`screens.studio.${value}`),
        }))}
        value={section}
        onChange={setSection}
        accessibilityLabel={t('screens.studio.sections')}
        testID="screen-studio-sections"
      />
      <View style={styles.body}>
        {section === 'overview' ? <Overview /> : null}
        {section === 'projects' ? <Projects /> : null}
        {section === 'notes' ? <Notes /> : null}
        {section === 'journal' ? (
          <SectionGate section="journal">
            <Journal />
          </SectionGate>
        ) : null}
        {section === 'ideas' ? <Ideas /> : null}
      </View>
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------- */

function ProjectCard({ id }: { id: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const data = useRepoQuery(
    ['projects', 'tasks', 'project_milestones', 'categories'],
    (r) => {
      const p = r.projects.get(id);
      if (!p) return null;
      return {
        p,
        progress: projectProgress(p.progressMethod, r.projects.tasks(id), r.milestones.list(id)),
        category: p.categoryId
          ? r.categories.list('project').find((c) => c.id === p.categoryId)?.name
          : undefined,
      };
    },
    [id],
  );
  if (!data) return null;
  const colour = habitColour(data.p.color ?? 'rosewood');
  const on = DARK_FILLS.has(colour) ? 'bg' : 'text';
  return (
    <Pressable
      onPress={() => openProject(id)}
      accessibilityRole="button"
      accessibilityLabel={data.p.name}
      testID={`project-card-${id}`}
      style={[styles.projectCard, { backgroundColor: theme.colors[colour] }]}>
      {data.category ? (
        <Text variant="micro" color={on} numberOfLines={1}>
          {data.category.toUpperCase()}
        </Text>
      ) : null}
      <Text variant="title" color={on} numberOfLines={3} style={styles.italic}>
        {data.p.name}
      </Text>
      <View style={styles.cardFoot}>
        {data.progress ? (
          <>
            <Text variant="caption" color={on} align="right">
              {Math.round(data.progress.ratio * 100)}%
            </Text>
            <ProgressBar value={data.progress.ratio} accessibilityLabel={t('studio.progress')} />
          </>
        ) : (
          <Text variant="caption" color={on}>
            {t('studio.noTasksYet')}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

function Overview() {
  const styles = useStyles();
  const preferences = usePreferences();
  const today = localDay(new Date());
  const data = useRepoQuery(
    ['projects', 'goals', 'notes', 'ideas', 'journal_entries'],
    (r) => ({
      projects: r.projects.list().filter((p) => p.status !== 'completed'),
      deadlines: r.deadlines.listBetween(today, addDays(today, 30)),
      notes: r.notes.list().slice(0, 3),
      ideas: r.ideas.list().slice(0, 3),
      entry: r.journal.list()[0],
    }),
    [today],
  );
  const empty = !data.projects.length && !data.notes.length && !data.ideas.length && !data.entry;
  return (
    <View style={styles.sections} testID="studio-overview">
      {empty ? <EmptyState title={t('studio.emptyTitle')} body={t('studio.emptyBody')} /> : null}
      {data.projects.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('studio.activeProjects')} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cards}>
            {data.projects.map((p) => (
              <ProjectCard key={p.id} id={p.id} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      {data.deadlines.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('today.upcoming')} />
          {data.deadlines.map((d) => (
            <View key={`${d.kind}:${d.id}`} style={styles.row}>
              <EntityMarker kind={d.kind === 'project' ? 'projectDeadline' : 'goalDeadline'} />
              <Text variant="body" style={styles.flex} numberOfLines={1}>
                {d.title}
              </Text>
              <Text variant="caption" color="textSecondary">
                {formatDay(d.date, { day: 'numeric', month: 'short' })}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {data.notes.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('studio.recentNotes')} />
          {data.notes.map((n) => (
            <NoteRow
              key={n.id}
              id={n.id}
              title={n.title}
              body={n.bodyMd}
              pinned={n.pinned}
              tags={[]}
            />
          ))}
        </View>
      ) : null}
      {data.ideas.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('screens.studio.ideas')} />
          {data.ideas.map((i) => (
            <View key={i.id} style={styles.row}>
              {i.ideaType ? (
                <Chip label={t(`studio.ideaTypes.${i.ideaType as IdeaType}`)} tone="blush" />
              ) : null}
              <Text variant="body" style={styles.flex} numberOfLines={1}>
                {i.title}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {data.entry ? (
        <View style={styles.section}>
          <SectionHeader title={t('studio.journal')} />
          <SectionGate section="journal">
            <EntryRow entry={data.entry} hidePreview={!!preferences?.hideJournalPreviews} />
          </SectionGate>
        </View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------------------------------- */

function Projects() {
  const styles = useStyles();
  const [showArchived, setShowArchived] = useState(false);
  const projects = useRepoQuery(['projects'], (r) => r.projects.list(showArchived), [showArchived]);
  return (
    <View style={styles.sections} testID="studio-projects">
      <Button
        label={t('studio.newProject')}
        icon={<PlusIcon />}
        onPress={() => router.push({ pathname: '/create/[kind]', params: { kind: 'project' } })}
        style={styles.start}
        testID="studio-new-project"
      />
      {projects.length === 0 ? (
        <EmptyState title={t('studio.noProjectsTitle')} body={t('studio.noProjectsBody')} />
      ) : (
        <View style={styles.grid}>
          {projects.map((p) => (
            <ProjectCard key={p.id} id={p.id} />
          ))}
        </View>
      )}
      <Switch
        label={t('studio.showArchived')}
        value={showArchived}
        onValueChange={setShowArchived}
      />
    </View>
  );
}

/* ------------------------------------------------------------------------------------------- */

function NoteRow({
  id,
  title,
  body,
  pinned,
  tags,
}: {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  tags: string[];
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => openNote(id)}
      accessibilityRole="button"
      testID={`note-row-${id}`}
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
      <Text variant="bodyStrong" numberOfLines={1}>
        {pinned ? '✦ ' : ''}
        {title || t('studio.untitled')}
      </Text>
      {body ? (
        <Text variant="label" color="textSecondary" numberOfLines={2}>
          {preview(body)}
        </Text>
      ) : null}
      {tags.length ? (
        <Text variant="caption" color="primary" numberOfLines={1}>
          {tags.map((x) => `#${x}`).join('  ')}
        </Text>
      ) : null}
    </Pressable>
  );
}

function Notes() {
  const styles = useStyles();
  const repos = useRepositories();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<NoteSort>('updated');
  const [tag, setTag] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);
  const data = useRepoQuery(
    ['notes', 'note_tags', 'tags'],
    (r) => ({ notes: r.notes.list({ query, sort, tag, archived }), tags: r.tags.list() }),
    [query, sort, tag, archived],
  );
  return (
    <View style={styles.sections} testID="studio-notes">
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('studio.searchNotes')}
        testID="notes-search"
      />
      <View style={styles.filters}>
        <Select<NoteSort>
          label={t('studio.sort')}
          value={sort}
          onChange={setSort}
          options={[
            { value: 'updated', label: t('studio.sortUpdated') },
            { value: 'created', label: t('studio.sortCreated') },
            { value: 'title', label: t('studio.sortTitle') },
          ]}
          testID="notes-sort"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}>
          <Chip
            label={t('studio.all')}
            selected={!tag && !archived}
            onPress={() => {
              setTag(null);
              setArchived(false);
            }}
          />
          {data.tags.map((x) => (
            <Chip
              key={x.id}
              label={`#${x.name}`}
              selected={tag === x.name}
              onPress={() => setTag(tag === x.name ? null : x.name)}
            />
          ))}
          <Chip
            label={t('studio.archived')}
            selected={archived}
            onPress={() => setArchived((a) => !a)}
            testID="notes-archived"
          />
        </ScrollView>
      </View>
      <Button
        label={t('studio.newNote')}
        icon={<PlusIcon />}
        onPress={() => openNote(repos.notes.create({}).id)}
        style={styles.start}
        testID="studio-new-note"
      />
      {data.notes.length === 0 ? (
        <Text variant="body" color="textSecondary" align="center" style={styles.emptyText}>
          {query || tag || archived ? t('studio.noMatches') : t('studio.noNotes')}
        </Text>
      ) : (
        data.notes.map((n) => (
          <NoteRow
            key={n.id}
            id={n.id}
            title={n.title}
            body={n.bodyMd}
            pinned={n.pinned}
            tags={n.tags}
          />
        ))
      )}
    </View>
  );
}

/* ------------------------------------------------------------------------------------------- */

function EntryRow({
  entry,
  hidePreview,
}: {
  entry: { id: string; entryDate: string; title: string; bodyMd: string; mood: number | null };
  hidePreview: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => openEntry(entry.id)}
      accessibilityRole="button"
      testID={`entry-row-${entry.id}`}
      style={({ pressed }) => [styles.entryRow, pressed && styles.pressed]}>
      <View style={styles.dateCol}>
        <Text variant="title">{Number(entry.entryDate.slice(8))}</Text>
        <Text variant="micro" color="textSecondary">
          {formatDay(entry.entryDate, { month: 'short' }).replace('.', '').toUpperCase()}
        </Text>
      </View>
      <View style={styles.flex}>
        <View style={styles.row}>
          <Text variant="title" style={[styles.flex, styles.italic]} numberOfLines={1}>
            {entry.title || t('studio.untitledEntry')}
          </Text>
          {entry.mood ? (
            <Text variant="caption" color="primary">
              ✦ {t(`reflection.moods.${MOODS[entry.mood - 1]}`)}
            </Text>
          ) : null}
        </View>
        {!hidePreview && entry.bodyMd ? (
          <Text variant="label" color="textSecondary" numberOfLines={2}>
            {preview(entry.bodyMd)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function Journal() {
  const styles = useStyles();
  const repos = useRepositories();
  const preferences = usePreferences();
  const [query, setQuery] = useState('');
  const [mood, setMood] = useState<number | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [thisMonth, setThisMonth] = useState(false);
  const today = localDay(new Date());
  const from = thisMonth ? `${today.slice(0, 7)}-01` : null;
  const data = useRepoQuery(
    ['journal_entries', 'journal_entry_tags', 'tags'],
    (r) => ({ entries: r.journal.list({ query, mood, tag, from }), tags: r.tags.list() }),
    [query, mood, tag, from],
  );
  const hide = !!preferences?.hideJournalPreviews;
  let lastMonth = '';
  return (
    <View style={styles.sections} testID="studio-journal">
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('studio.searchJournal')}
        testID="journal-search"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}>
        <Chip
          label={t('studio.all')}
          selected={!mood && !tag && !thisMonth}
          onPress={() => {
            setMood(null);
            setTag(null);
            setThisMonth(false);
          }}
        />
        <Chip
          label={t('studio.thisMonth')}
          selected={thisMonth}
          onPress={() => setThisMonth((v) => !v)}
        />
        {MOODS.map((m, i) => (
          <Chip
            key={m}
            label={t(`reflection.moods.${m}`)}
            selected={mood === i + 1}
            onPress={() => setMood(mood === i + 1 ? null : i + 1)}
          />
        ))}
        {data.tags.map((x) => (
          <Chip
            key={x.id}
            label={`#${x.name}`}
            selected={tag === x.name}
            onPress={() => setTag(tag === x.name ? null : x.name)}
          />
        ))}
      </ScrollView>
      <Button
        label={t('studio.newEntry')}
        icon={<PlusIcon />}
        onPress={() => openEntry(repos.journal.create({ entryDate: today }).id)}
        style={styles.start}
        testID="studio-new-entry"
      />
      {data.entries.length === 0 ? (
        <Text variant="body" color="textSecondary" align="center" style={styles.emptyText}>
          {query || mood || tag || thisMonth ? t('studio.noMatches') : t('studio.noEntries')}
        </Text>
      ) : (
        data.entries.map((e) => {
          const month = e.entryDate.slice(0, 7);
          const header = month !== lastMonth && month !== today.slice(0, 7);
          lastMonth = month;
          return (
            <View key={e.id}>
              {header ? (
                <SectionHeader
                  title={formatDay(`${month}-01`, { month: 'long', year: 'numeric' })}
                />
              ) : null}
              <EntryRow entry={e} hidePreview={hide} />
            </View>
          );
        })
      )}
      <Switch
        label={t('studio.hidePreviews')}
        description={t('studio.hidePreviewsBody')}
        value={hide}
        onValueChange={(v) => repos.preferences.update({ hideJournalPreviews: v })}
        testID="journal-hide-previews"
      />
    </View>
  );
}

/* ------------------------------------------------------------------------------------------- */

function Ideas() {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const [type, setType] = useState<IdeaType | null>(null);
  const [filter, setFilter] = useState<IdeaType | 'archived' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const ideas = useRepoQuery(['ideas'], (r) => r.ideas.list(filter === 'archived'), [filter]);
  const visible =
    filter && filter !== 'archived' ? ideas.filter((i) => i.ideaType === filter) : ideas;

  const capture = () => {
    if (!draft.trim()) return;
    repos.ideas.create({ title: draft, ideaType: type });
    setDraft('');
  };
  const convert = (idea: Idea, target: ConvertTarget) => {
    const result = repos.ideas.convert(idea.id, target);
    setOpen(null);
    if (!result) return;
    toast({ message: t(`studio.converted.${target}`) });
    if (target === 'note') openNote(result.id);
    if (target === 'project') openProject(result.id);
    if (target === 'task') router.push({ pathname: '/task/[id]', params: { id: result.id } });
  };
  const openConverted = (idea: Idea) => {
    if (!idea.convertedToId) return;
    if (idea.convertedToType === 'note') openNote(idea.convertedToId);
    if (idea.convertedToType === 'project') openProject(idea.convertedToId);
    if (idea.convertedToType === 'task')
      router.push({ pathname: '/task/[id]', params: { id: idea.convertedToId } });
  };

  return (
    <View style={styles.sections} testID="studio-ideas">
      <View style={styles.capture}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={capture}
          placeholder={t('studio.captureIdea')}
          placeholderTextColor={theme.colors.textSecondary}
          maxLength={300}
          returnKeyType="done"
          accessibilityLabel={t('studio.captureIdea')}
          style={styles.captureInput}
          testID="idea-capture"
        />
        <Pressable
          onPress={capture}
          accessibilityRole="button"
          accessibilityLabel={t('studio.addIdea')}
          style={styles.captureButton}
          testID="idea-add">
          <Plus size={theme.iconSize.md} color={theme.colors.onPrimary} />
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}>
        {IDEA_TYPES.map((x) => (
          <Chip
            key={x}
            label={t(`studio.ideaTypes.${x}`)}
            selected={type === x}
            onPress={() => setType(type === x ? null : x)}
            tone="blush"
          />
        ))}
      </ScrollView>
      <SectionHeader title={t('studio.filter')} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}>
        <Chip label={t('studio.all')} selected={filter === null} onPress={() => setFilter(null)} />
        {IDEA_TYPES.map((x) => (
          <Chip
            key={x}
            label={t(`studio.ideaTypes.${x}`)}
            selected={filter === x}
            onPress={() => setFilter(filter === x ? null : x)}
          />
        ))}
        <Chip
          label={t('studio.archived')}
          selected={filter === 'archived'}
          onPress={() => setFilter(filter === 'archived' ? null : 'archived')}
          testID="ideas-archived"
        />
      </ScrollView>
      {visible.length === 0 ? (
        <Text variant="body" color="textSecondary" align="center" style={styles.emptyText}>
          {t('studio.noIdeas')}
        </Text>
      ) : (
        visible.map((idea) => (
          <View key={idea.id} style={styles.listRow} testID={`idea-${idea.id}`}>
            <View style={styles.row}>
              {idea.ideaType ? (
                <Chip label={t(`studio.ideaTypes.${idea.ideaType as IdeaType}`)} tone="blush" />
              ) : null}
              <Text variant="caption" color="textSecondary" style={styles.flex} align="right">
                {formatDay(idea.createdAt.slice(0, 10), { day: 'numeric', month: 'short' })}
              </Text>
            </View>
            <Text variant="body" color={idea.archivedAt ? 'textSecondary' : 'text'}>
              {idea.title}
            </Text>
            {idea.convertedToType ? (
              <Pressable onPress={() => openConverted(idea)} accessibilityRole="link">
                <Text variant="caption" color="sageDeep">
                  ✓ {t(`studio.became.${idea.convertedToType as ConvertTarget}`)} ›
                </Text>
              </Pressable>
            ) : open === idea.id ? (
              <View style={styles.chips}>
                <Text variant="eyebrow" color="textSecondary">
                  {t('studio.turnInto')}
                </Text>
                {(['note', 'task', 'project'] as const).map((target) => (
                  <Chip
                    key={target}
                    label={t(`studio.convertTo.${target}`)}
                    onPress={() => convert(idea, target)}
                    testID={`idea-convert-${target}`}
                  />
                ))}
                <Chip
                  label={idea.archivedAt ? t('studio.unarchive') : t('studio.archive')}
                  onPress={() => {
                    setOpen(null);
                    repos.ideas.setArchived(idea.id, !idea.archivedAt);
                  }}
                />
              </View>
            ) : (
              <Button
                label={t('studio.ideaActions')}
                variant="ghost"
                onPress={() => setOpen(idea.id)}
                style={styles.end}
                testID={`idea-actions-${idea.id}`}
              />
            )}
          </View>
        ))
      )}
    </View>
  );
}

function PlusIcon() {
  const theme = useTheme();
  return <Plus size={theme.iconSize.sm} color={theme.colors.onPrimary} />;
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.spacing.lg },
  sections: { gap: t.spacing.lg },
  section: { gap: t.spacing.xs },
  cards: { gap: t.spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm },
  projectCard: {
    width: 160,
    minHeight: 170,
    borderRadius: t.radius.md,
    padding: t.spacing.sm,
    gap: t.spacing.xxs,
  },
  cardFoot: { marginTop: 'auto', gap: t.spacing.xxs },
  italic: { fontFamily: t.typography.display.fontFamily },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, minHeight: 36 },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  end: { alignSelf: 'flex-end' },
  filters: { gap: t.spacing.xs },
  chips: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, flexWrap: 'wrap' },
  listRow: {
    gap: t.spacing.xxs,
    paddingVertical: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  entryRow: {
    flexDirection: 'row',
    gap: t.spacing.md,
    paddingVertical: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  dateCol: { width: 40, alignItems: 'center' },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  emptyText: { paddingVertical: t.spacing.lg },
  capture: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  captureInput: {
    ...t.typography.diary,
    flex: 1,
    color: t.colors.text,
    borderBottomWidth: t.borderWidth.thin,
    borderBottomColor: t.colors.border,
    paddingVertical: t.spacing.xs,
  },
  captureButton: {
    width: 40,
    height: 40,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
