import { router } from 'expo-router';
import { ChevronLeft, MoreHorizontal, Pin, PinOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BottomSheet,
  Button,
  EmptyState,
  IconButton,
  Select,
  SyncStatusBadge,
  Text,
  useToast,
} from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { useRepoQuery } from '@/db/useRepoQuery';
import type { AutosaveStatus } from '@/domain/autosave';
import { toggleChecklist } from '@/domain/markdown';
import { AttachmentStrip } from '@/features/attachments/AttachmentStrip';
import { currentLocale, t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { MarkdownEditor } from './MarkdownEditor';
import { MarkdownView } from './MarkdownView';
import { TagEditor } from './TagEditor';
import { useAutosave } from './useAutosave';

export function AutosaveBadge({ status }: { status: AutosaveStatus }) {
  if (status === 'idle') return null;
  if (status === 'error') {
    return (
      <Text variant="caption" color="error">
        {t('editor.saveFailed')}
      </Text>
    );
  }
  if (status === 'pending' || status === 'saving') {
    return (
      <Text variant="caption" color="textSecondary" testID="autosave-saving">
        {t('editor.saving')}
      </Text>
    );
  }
  return <SyncStatusBadge status="saved" testID="autosave-saved" />;
}

/**
 * Note editor (SPEC §12.2, approved design 14-note-editor): title, Markdown body with toolbar and a
 * read mode with tappable checklists, debounced autosave with status, tags, project link, images;
 * pin / archive / duplicate / delete with Undo. An empty note is removed when you leave it.
 */
export function NoteScreen({ id }: { id: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const repos = useRepositories();
  const toast = useToast();
  const [initial] = useState(() => repos.notes.get(id));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.bodyMd ?? '');
  const [editing, setEditing] = useState(!initial?.bodyMd);
  const [menu, setMenu] = useState(false);
  const latest = useRef({ title, body });
  const meta = useRepoQuery(
    ['notes', 'note_tags', 'tags', 'projects'],
    (r) => ({
      note: r.notes.get(id),
      tags: r.notes.tagsOf(id),
      projects: r.projects.list(),
    }),
    [id],
  );

  const { change, flush, status } = useAutosave<{ title: string; body: string }>((v) => {
    repos.notes.update(id, { title: v.title, bodyMd: v.body });
  });

  // Runs after the autosave flush on unmount: a note left empty is not kept.
  useEffect(
    () => () => {
      const n = repos.notes.get(id);
      if (n && !n.title.trim() && !n.bodyMd.trim()) repos.notes.remove(id);
    },
    [repos, id],
  );

  if (!initial) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <EmptyState title={t('studio.noteMissing')} />
      </View>
    );
  }

  const update = (next: { title?: string; body?: string }) => {
    latest.current = { ...latest.current, ...next };
    if (next.title !== undefined) setTitle(next.title);
    if (next.body !== undefined) setBody(next.body);
    change(latest.current);
  };
  const note = meta.note;
  const close = () => {
    flush();
    if (router.canGoBack()) router.back();
    else router.replace('/studio');
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.root, { paddingTop: insets.top }]}
      testID="screen-note">
      <View style={styles.header}>
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel={t('common.back')}
          onPress={close}
          testID="note-back"
        />
        <Text variant="title" style={styles.headerTitle}>
          {t('studio.notes')}
        </Text>
        <AutosaveBadge status={status} />
        {note ? (
          <IconButton
            icon={note.pinned ? PinOff : Pin}
            accessibilityLabel={t(note.pinned ? 'studio.unpin' : 'studio.pin')}
            onPress={() => repos.notes.setPinned(id, !note.pinned)}
            testID="note-pin"
          />
        ) : null}
        <IconButton
          icon={MoreHorizontal}
          accessibilityLabel={t('studio.more')}
          onPress={() => setMenu(true)}
          testID="note-more"
        />
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + theme.spacing.xxxl },
        ]}
        keyboardShouldPersistTaps="handled">
        <Text variant="eyebrow" color="textSecondary">
          {new Intl.DateTimeFormat(currentLocale(), {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date(note?.updatedAt ?? initial.updatedAt))}
          {note?.archivedAt ? ` · ${t('studio.archived')}` : ''}
        </Text>
        <TextInput
          value={title}
          onChangeText={(v) => update({ title: v })}
          placeholder={t('studio.noteTitle')}
          placeholderTextColor={theme.colors.disabledText}
          maxLength={300}
          multiline
          accessibilityLabel={t('studio.noteTitle')}
          style={styles.title}
          testID="note-title"
        />
        {editing ? (
          <MarkdownEditor
            value={body}
            onChange={(v) => update({ body: v })}
            placeholder={t('studio.noteBody')}
            autoFocus={!initial.bodyMd && !!initial.title}
            testID="note-body"
          />
        ) : (
          <MarkdownView
            markdown={body}
            onToggle={(line) => update({ body: toggleChecklist(body, line) })}
            onPressText={() => setEditing(true)}
            testID="note-read"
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
          testID="note-mode"
        />

        <View style={styles.meta}>
          <TagEditor
            tags={meta.tags}
            onChange={(tags) => repos.notes.setTags(id, tags)}
            testID="note-tags"
          />
          <Select<string>
            label={t('studio.linkedProject')}
            value={note?.projectId ?? 'none'}
            options={[
              { value: 'none', label: t('studio.noProject') },
              ...meta.projects.map((p) => ({ value: p.id, label: p.name })),
            ]}
            onChange={(v) => repos.notes.update(id, { projectId: v === 'none' ? null : v })}
            testID="note-project"
          />
          <AttachmentStrip entityType="note" entityId={id} testID="note-attachments" />
        </View>
      </ScrollView>

      <BottomSheet open={menu} onClose={() => setMenu(false)} title={t('studio.more')}>
        <View style={styles.menu}>
          <Button
            label={note?.archivedAt ? t('studio.unarchive') : t('studio.archive')}
            variant="secondary"
            fullWidth
            onPress={() => {
              setMenu(false);
              repos.notes.setArchived(id, !note?.archivedAt);
            }}
            testID="note-archive"
          />
          <Button
            label={t('tasks.duplicate')}
            variant="secondary"
            fullWidth
            onPress={() => {
              setMenu(false);
              flush();
              const copy = repos.notes.duplicate(id);
              if (copy) router.replace({ pathname: '/note/[id]', params: { id: copy.id } });
            }}
            testID="note-duplicate"
          />
          <Button
            label={t('studio.deleteNote')}
            variant="destructive"
            fullWidth
            onPress={() => {
              setMenu(false);
              flush();
              repos.notes.remove(id);
              toast({ message: t('studio.noteDeleted'), onUndo: () => repos.notes.restore(id) });
              close();
            }}
            testID="note-delete"
          />
        </View>
      </BottomSheet>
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
  menu: { gap: t.spacing.xs, paddingBottom: t.spacing.sm },
}));
