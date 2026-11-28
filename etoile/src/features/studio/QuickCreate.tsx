import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Chip, TextField, useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { localDay } from '@/domain/dates';
import { IDEA_TYPES, type IdeaType } from '@/domain/projects';
import { FormRow, FormShell } from '@/features/quick-create/FormShell';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';
import { ideaInputSchema } from '@/validation';

/**
 * Quick-create "Note" / "Journal entry": creates the row and replaces this screen with the editor
 * (which autosaves and drops the row if it is left empty). The ref guards against a double create.
 */
export function CreateAndOpen({ kind }: { kind: 'note' | 'journal' }) {
  const repos = useRepositories();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (kind === 'note') {
      router.replace({ pathname: '/note/[id]', params: { id: repos.notes.create({}).id } });
    } else {
      const entry = repos.journal.create({ entryDate: localDay(new Date()) });
      router.replace({ pathname: '/journal/[id]', params: { id: entry.id } });
    }
  }, [kind, repos]);
  return null;
}

/** Quick-create "Idea" (SPEC §12.4): title, type, a short text. */
export function IdeaForm() {
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [type, setType] = useState<IdeaType | null>(null);
  const [error, setError] = useState(false);

  const save = () => {
    const parsed = ideaInputSchema.safeParse({ title, body: body.trim() || null, ideaType: type });
    if (!parsed.success) {
      setError(true);
      return;
    }
    repos.ideas.create(parsed.data);
    toast({ message: t('studio.ideaSaved') });
    if (router.canGoBack()) router.back();
    else router.replace('/studio');
  };

  return (
    <FormShell
      title={t('studio.newIdea')}
      saveLabel={t('forms.save')}
      onSave={save}
      testID="idea-form">
      <TextField
        label={t('forms.task.titleLabel')}
        placeholder={t('studio.captureIdea')}
        value={title}
        onChangeText={(v) => {
          setTitle(v);
          setError(false);
        }}
        error={error ? t('forms.required') : undefined}
        autoFocus
        maxLength={300}
        testID="idea-title"
      />
      <FormRow label={t('studio.ideaType')} stacked>
        <View style={styles.chips}>
          {IDEA_TYPES.map((x) => (
            <Chip
              key={x}
              label={t(`studio.ideaTypes.${x}`)}
              selected={type === x}
              onPress={() => setType(type === x ? null : x)}
            />
          ))}
        </View>
      </FormRow>
      <TextField
        label={t('forms.task.description')}
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={5_000}
        testID="idea-body"
      />
    </FormShell>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
}));
