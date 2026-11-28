import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Chip } from '@/components/ui';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

/** Tag chips with "remove on tap" and an inline "+ tag" field (approved design 14-note-editor). */
export function TagEditor({
  tags,
  onChange,
  testID,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  testID?: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const [draft, setDraft] = useState('');
  const add = () => {
    const name = draft.trim().replace(/^#/, '');
    setDraft('');
    if (!name || tags.some((x) => x.toLowerCase() === name.toLowerCase())) return;
    onChange([...tags, name]);
  };
  return (
    <View style={styles.row} testID={testID}>
      {tags.map((tag) => (
        <Chip
          key={tag}
          label={`#${tag} ×`}
          tone="blush"
          onPress={() => onChange(tags.filter((x) => x !== tag))}
          testID={`tag-${tag}`}
        />
      ))}
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={add}
        onBlur={add}
        placeholder={t('studio.addTag')}
        placeholderTextColor={theme.colors.primary}
        maxLength={40}
        autoCapitalize="none"
        returnKeyType="done"
        submitBehavior="submit"
        accessibilityLabel={t('studio.addTag')}
        style={styles.input}
        testID={testID ? `${testID}-input` : undefined}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.spacing.xs },
  input: { ...t.typography.label, color: t.colors.text, minWidth: 100, minHeight: 32, padding: 0 },
}));
