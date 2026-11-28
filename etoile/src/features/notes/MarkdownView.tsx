import { Pressable, View } from 'react-native';

import { Checkbox, Text } from '@/components/ui';
import { parseMarkdown, type Inline } from '@/domain/markdown';
import { makeStyles } from '@/theme';

function Spans({ inline, diary }: { inline: Inline[]; diary: boolean }) {
  const styles = useStyles();
  return (
    <>
      {inline.map((span, i) => (
        <Text
          key={i}
          variant={diary ? 'diary' : 'body'}
          style={[span.bold && styles.bold, span.italic && !diary && styles.italic]}>
          {span.text}
        </Text>
      ))}
    </>
  );
}

/**
 * Rendered read mode (SPEC §5.7): headings, paragraphs, bullet / numbered lists and checklists
 * whose items can be tapped. `diary` uses the journal reading type (SPEC §6.3 exception).
 */
export function MarkdownView({
  markdown,
  onToggle,
  diary = false,
  onPressText,
  testID,
}: {
  markdown: string;
  onToggle?: (line: number) => void;
  diary?: boolean;
  /** Tap on text (not a checkbox) — switches to editing. */
  onPressText?: () => void;
  testID?: string;
}) {
  const styles = useStyles();
  const blocks = parseMarkdown(markdown);
  return (
    <Pressable onPress={onPressText} disabled={!onPressText} accessible={false} testID={testID}>
      <View style={styles.root}>
        {blocks.map((b, i) => {
          switch (b.type) {
            case 'blank':
              return <View key={i} style={styles.blank} />;
            case 'heading':
              return (
                <Text
                  key={i}
                  variant={b.level <= 1 ? 'headline' : 'title'}
                  accessibilityRole="header">
                  {b.inline.map((s) => s.text).join('')}
                </Text>
              );
            case 'bullet':
              return (
                <View key={i} style={styles.item}>
                  <Text variant="body" color="rosewood">
                    •
                  </Text>
                  <Text variant="body" style={styles.flex}>
                    <Spans inline={b.inline} diary={diary} />
                  </Text>
                </View>
              );
            case 'numbered':
              return (
                <View key={i} style={styles.item}>
                  <Text variant="body" color="textSecondary">
                    {b.number}.
                  </Text>
                  <Text variant="body" style={styles.flex}>
                    <Spans inline={b.inline} diary={diary} />
                  </Text>
                </View>
              );
            case 'checklist': {
              const label = b.inline.map((s) => s.text).join('');
              return (
                <View key={i} style={styles.item}>
                  <Checkbox
                    checked={b.checked}
                    onChange={() => onToggle?.(b.line)}
                    disabled={!onToggle}
                    accessibilityLabel={label}
                    testID={`md-check-${b.line}`}
                  />
                  <Text
                    variant="body"
                    color={b.checked ? 'textSecondary' : 'text'}
                    style={[styles.flex, b.checked && styles.struck]}>
                    <Spans inline={b.inline} diary={false} />
                  </Text>
                </View>
              );
            }
            default:
              return (
                <Text key={i} variant={diary ? 'diary' : 'body'}>
                  <Spans inline={b.inline} diary={diary} />
                </Text>
              );
          }
        })}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.xxs },
  blank: { height: t.spacing.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, minHeight: 32 },
  flex: { flex: 1 },
  bold: { fontFamily: t.typography.bodyStrong.fontFamily },
  italic: { fontFamily: t.typography.diary.fontFamily },
  struck: { textDecorationLine: 'line-through' },
}));
