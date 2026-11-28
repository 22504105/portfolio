import {
  Bold,
  CheckSquare,
  Heading,
  Italic,
  List,
  ListOrdered,
  type LucideIcon,
} from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { applyFormat, continueList, type Format, type Selection } from '@/domain/markdown';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

const TOOLS: { format: Format; icon: LucideIcon }[] = [
  { format: 'heading', icon: Heading },
  { format: 'bold', icon: Bold },
  { format: 'italic', icon: Italic },
  { format: 'bullet', icon: List },
  { format: 'numbered', icon: ListOrdered },
  { format: 'checklist', icon: CheckSquare },
];

/**
 * Markdown editor (SPEC §5.7): a plain multiline TextInput plus a toolbar that inserts syntax at
 * the selection; Enter at the end of a list item continues the list. No WebView.
 */
export function MarkdownEditor({
  value,
  onChange,
  placeholder,
  autoFocus,
  testID,
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  testID?: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [selection, setSelection] = useState<Selection>({ start: value.length, end: value.length });
  const [controlled, setControlled] = useState<Selection | undefined>(undefined);

  const apply = (format: Format) => {
    const edit = applyFormat(value, selection, format);
    onChange(edit.text);
    setSelection(edit.selection);
    setControlled(edit.selection);
    inputRef.current?.focus();
  };

  return (
    <View style={styles.root}>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.toolbar}
        accessibilityRole="toolbar">
        {TOOLS.map(({ format, icon: Icon }) => (
          <Pressable
            key={format}
            onPress={() => apply(format)}
            accessibilityRole="button"
            accessibilityLabel={t(`editor.${format}`)}
            testID={`md-tool-${format}`}
            style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
            <Icon size={theme.iconSize.md} color={theme.colors.text} />
          </Pressable>
        ))}
      </ScrollView>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(next) => {
          setControlled(undefined);
          const continued = continueList(value, next);
          if (continued !== null) {
            onChange(continued);
            const pos = selection.start + (continued.length - value.length);
            setSelection({ start: pos, end: pos });
            setControlled({ start: pos, end: pos });
          } else {
            onChange(next);
          }
        }}
        selection={controlled}
        onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
        multiline
        autoFocus={autoFocus}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.disabledText}
        selectionColor={theme.colors.primary}
        cursorColor={theme.colors.primary}
        accessibilityLabel={placeholder}
        style={styles.input}
        textAlignVertical="top"
        testID={testID}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.xs },
  toolbar: {
    gap: t.spacing.xxs,
    paddingVertical: t.spacing.xxs,
    borderTopWidth: t.borderWidth.hairline,
    borderBottomWidth: t.borderWidth.hairline,
    borderColor: t.colors.border,
  },
  tool: {
    width: t.touchTarget,
    height: 40,
    borderRadius: t.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  input: {
    ...t.typography.body,
    color: t.colors.text,
    minHeight: 240,
    padding: 0,
  },
}));
