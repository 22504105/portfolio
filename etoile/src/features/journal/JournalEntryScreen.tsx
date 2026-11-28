import { router } from 'expo-router';
import { ChevronLeft, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, DateField, EmptyState, IconButton, Text, useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { useRepoQuery } from '@/db/useRepoQuery';
import { localDay } from '@/domain/dates';
import { toggleChecklist } from '@/domain/markdown';
import { AttachmentStrip } from '@/features/attachments/AttachmentStrip';
import { longDate } from '@/features/calendar/dateFormat';
import { MarkdownEditor } from '@/features/notes/MarkdownEditor';
import { MarkdownView } from '@/features/notes/MarkdownView';
import { AutosaveBadge } from '@/features/notes/NoteScreen';
import { TagEditor } from '@/features/notes/TagEditor';
import { useAutosave } from '@/features/notes/useAutosave';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

export const MOODS = ['heavy', 'low', 'steady', 'bright', 'radiant'] as const;

const fromDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Journal entry (SPEC §12.3, approved design 15-journal-entry): date, mood in words, title,
 * Markdown text read in the diary type, tags and images; autosaves like notes. An entry left empty
 * is not kept.
 */
export function JournalEntryScreen({ id }: { id: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const repos = useRepositories();
  const toast = useToast();
  const [initial] = useState(() => repos.journal.get(id));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.bodyMd ?? '');
  const [editing, setEditing] = useState(!initial?.bodyMd);
  const latest = useRef({ title, body });
  const meta = useRepoQuery(
    ['journal_entries', 'journal_entry_tags', 'tags'],
    (r) => ({ entry: r.journal.get(id), tags: r.journal.tagsOf(id) }),
    [id],
  );
  const { change, flush, status } = useAutosave<{ title: string; body: string }>((v) => {
    repos.journal.update(id, { title: v.title, bodyMd: v.body });
  });

  useEffect(
    () => () => {
      const e = repos.journal.get(id);
      if (e && !e.title.trim() && !e.bodyMd.trim()) repos.journal.remove(id);
    },
    [repos, id],
  );

  if (!initial || !meta.entry) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <EmptyState title={t('studio.entryMissing')} />
      </View>
    );
  }
  const entry = meta.entry;
  const update = (next: { title?: string; body?: string }) => {
    latest.current = { ...latest.current, ...next };
    if (next.title !== undefined) setTitle(next.title);
    if (next.body !== undefined) setBody(next.body);
    change(latest.current);
  };
  const close = () => {
    flush();
    if (router.canGoBack()) router.back();
    else router.replace('/studio');
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.root, { paddingTop: insets.top }]}
      testID="screen-journal-entry">
      <View style={styles.header}>
        <IconButton icon={ChevronLeft} accessibilityLabel={t('common.back')} onPress={close} />
        <Text variant="title" style={styles.headerTitle}>
          {t('studio.journal')}
        </Text>
        <AutosaveBadge status={status} />
        <IconButton
          icon={Trash2}
          accessibilityLabel={t('studio.deleteEntry')}
          onPress={() => {
            flush();
            repos.journal.remove(id);
            toast({ message: t('studio.entryDeleted'), onUndo: () => repos.journal.restore(id) });
            close();
          }}
          testID="entry-delete"
        />
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + theme.spacing.xxxl },
        ]}
        keyboardShouldPersistTaps="handled">
        <DateField
          label={t('events.date')}
          value={fromDay(entry.entryDate)}
          format={() => longDate(entry.entryDate)}
          onChange={(d) => repos.journal.update(id, { entryDate: localDay(d) })}
          testID="entry-date"
        />
        <View
          style={styles.moods}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('reflection.mood')}>
          {MOODS.map((mood, i) => {
            const selected = entry.mood === i + 1;
            return (
              <Pressable
                key={mood}
                onPress={() => repos.journal.update(id, { mood: selected ? null : i + 1 })}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                testID={`entry-mood-${i + 1}`}
                style={styles.mood}>
                <Text variant="micro" color="primary" style={!selected && styles.hidden}>
                  ✦
                </Text>
                <Text
                  variant="label"
                  color={selected ? 'primary' : 'textSecondary'}
                  numberOfLines={1}
                  adjustsFontSizeToFit>
                  {t(`reflection.moods.${mood}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={title}
          onChangeText={(v) => update({ title: v })}
          placeholder={t('studio.entryTitle')}
          placeholderTextColor={theme.colors.disabledText}
          maxLength={300}
          multiline
          accessibilityLabel={t('studio.entryTitle')}
          style={styles.title}
          testID="entry-title"
        />
        {editing ? (
          <MarkdownEditor
            value={body}
            onChange={(v) => update({ body: v })}
            placeholder={t('studio.entryBody')}
            testID="entry-body"
          />
        ) : (
          <MarkdownView
            markdown={body}
            diary
            onToggle={(line) => update({ body: toggleChecklist(body, line) })}
            onPressText={() => setEditing(true)}
            testID="entry-read"
          />
        )}
        <Button
          label={editing ? t('editor.read') : t('editor.edit')}
          variant="ghost"
          onPress={() => {
            flush();
            setEditing((e) => !e);
          }}
          style={styles.start}
          testID="entry-mode"
        />
        <View style={styles.meta}>
          <TagEditor
            tags={meta.tags}
            onChange={(tags) => repos.journal.setTags(id, tags)}
            testID="entry-tags"
          />
          <AttachmentStrip entityType="journal_entry" entityId={id} testID="entry-attachments" />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.xxs,
    paddingHorizontal: t.spacing.md,
    minHeight: 56,
  },
  headerTitle: { flex: 1, fontFamily: t.typography.display.fontFamily },
  content: { paddingHorizontal: t.spacing.lg, gap: t.spacing.sm },
  moods: { flexDirection: 'row' },
  mood: { flex: 1, alignItems: 'center', minHeight: t.touchTarget, justifyContent: 'center' },
  hidden: { opacity: 0 },
  title: {
    ...t.typography.headline,
    fontFamily: t.typography.display.fontFamily,
    color: t.colors.text,
    padding: 0,
  },
  start: { alignSelf: 'flex-start' },
  meta: {
    gap: t.spacing.md,
    paddingTop: t.spacing.md,
    borderTopWidth: t.borderWidth.hairline,
    borderTopColor: t.colors.border,
  },
}));
