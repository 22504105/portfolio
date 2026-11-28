/**
 * Markdown for notes and journal entries (SPEC §5.7): toolbar actions that insert syntax into a
 * plain `TextInput`, a small parser for the rendered read mode, and checklist toggling. Only the
 * subset the toolbar writes is rendered specially; everything else shows as text.
 */

export type Selection = { start: number; end: number };
export type Edit = { text: string; selection: Selection };
export type Format = 'heading' | 'bold' | 'italic' | 'bullet' | 'numbered' | 'checklist';

const lineStart = (text: string, pos: number) => text.lastIndexOf('\n', pos - 1) + 1;
const lineEnd = (text: string, pos: number) => {
  const i = text.indexOf('\n', pos);
  return i === -1 ? text.length : i;
};

const LINE_PREFIX = /^(#{1,6} |[-*] \[[ xX]\] |[-*] |\d+\. )/;

/**
 * Applies a toolbar format at the selection.
 * - bold / italic wrap the selection (or insert an empty pair with the cursor inside); applying
 *   to an already wrapped selection unwraps it;
 * - line formats (heading, bullet, numbered, checklist) set the prefix of every selected line,
 *   replacing another line prefix, or remove it when every line already has it.
 */
export function applyFormat(text: string, selection: Selection, format: Format): Edit {
  const { start, end } = selection;
  if (format === 'bold' || format === 'italic') {
    const mark = format === 'bold' ? '**' : '*';
    const before = text.slice(start - mark.length, start);
    const after = text.slice(end, end + mark.length);
    if (
      before === mark &&
      after === mark &&
      !(format === 'italic' && text.slice(start - 2, start) === '**')
    ) {
      return {
        text:
          text.slice(0, start - mark.length) +
          text.slice(start, end) +
          text.slice(end + mark.length),
        selection: { start: start - mark.length, end: end - mark.length },
      };
    }
    return {
      text: text.slice(0, start) + mark + text.slice(start, end) + mark + text.slice(end),
      selection: { start: start + mark.length, end: end + mark.length },
    };
  }

  const from = lineStart(text, start);
  const to = lineEnd(text, Math.max(start, end));
  const lines = text.slice(from, to).split('\n');
  const prefixFor = (i: number) =>
    format === 'heading'
      ? '## '
      : format === 'bullet'
        ? '- '
        : format === 'checklist'
          ? '- [ ] '
          : `${i + 1}. `;
  const has = (line: string) => {
    const m = LINE_PREFIX.exec(line)?.[0] ?? '';
    if (format === 'heading') return m.startsWith('#');
    if (format === 'checklist') return /^[-*] \[[ xX]\] $/.test(m);
    if (format === 'bullet') return /^[-*] $/.test(m);
    return /^\d+\. $/.test(m);
  };
  const remove = lines.every((l) => has(l));
  const next = lines.map((line, i) => {
    const bare = line.replace(LINE_PREFIX, '');
    return remove ? bare : prefixFor(i) + bare;
  });
  const replaced = next.join('\n');
  const newText = text.slice(0, from) + replaced + text.slice(to);
  const delta = replaced.length - (to - from);
  // Keep the cursor at the end of the edited lines when nothing was selected.
  const cursor =
    start === end ? Math.max(from, end + (next[0].length - lines[0].length)) : end + delta;
  return {
    text: newText,
    selection:
      start === end ? { start: cursor, end: cursor } : { start: from, end: from + replaced.length },
  };
}

/** Continue a list when Enter is pressed at the end of a list line ("- [ ] " → next item). */
export function continueList(previous: string, next: string): string | null {
  if (next.length !== previous.length + 1) return null;
  let i = 0;
  while (i < previous.length && previous[i] === next[i]) i++;
  if (next[i] !== '\n') return null;
  const lineText = previous.slice(lineStart(previous, i), i);
  const m = /^([-*] \[[ xX]\] |[-*] |(\d+)\. )(.*)$/.exec(lineText);
  if (!m) return null;
  if (!m[3].trim()) {
    // Enter on an empty item ends the list.
    const s = lineStart(previous, i);
    return previous.slice(0, s) + previous.slice(i) + next.slice(i + 1, i + 1);
  }
  const prefix = m[2] ? `${Number(m[2]) + 1}. ` : m[1].replace(/\[[xX]\]/, '[ ]');
  return next.slice(0, i + 1) + prefix + next.slice(i + 1);
}

export type Inline = { text: string; bold: boolean; italic: boolean };

export type Block =
  | { type: 'heading'; level: number; inline: Inline[] }
  | { type: 'paragraph'; inline: Inline[] }
  | { type: 'bullet'; inline: Inline[] }
  | { type: 'numbered'; number: number; inline: Inline[] }
  | { type: 'checklist'; checked: boolean; line: number; inline: Inline[] }
  | { type: 'blank' };

/** `**bold**` and `*italic*` spans; unmatched markers stay as text. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /(\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), bold: false, italic: false });
    if (m[2] !== undefined) out.push({ text: m[2], bold: true, italic: false });
    else out.push({ text: m[3], bold: false, italic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false, italic: false });
  return out.length ? out : [{ text: '', bold: false, italic: false }];
}

export function parseMarkdown(md: string): Block[] {
  return md.split('\n').map((line, index): Block => {
    let m: RegExpExecArray | null;
    if (!line.trim()) return { type: 'blank' };
    if ((m = /^(#{1,6}) (.*)$/.exec(line))) {
      return { type: 'heading', level: m[1].length, inline: parseInline(m[2]) };
    }
    if ((m = /^[-*] \[([ xX])\] (.*)$/.exec(line))) {
      return { type: 'checklist', checked: m[1] !== ' ', line: index, inline: parseInline(m[2]) };
    }
    if ((m = /^[-*] (.*)$/.exec(line))) return { type: 'bullet', inline: parseInline(m[1]) };
    if ((m = /^(\d+)\. (.*)$/.exec(line))) {
      return { type: 'numbered', number: Number(m[1]), inline: parseInline(m[2]) };
    }
    return { type: 'paragraph', inline: parseInline(line) };
  });
}

/** Flips `- [ ]` ↔ `- [x]` on one line (read mode tap). Other lines are untouched. */
export function toggleChecklist(md: string, line: number): string {
  const lines = md.split('\n');
  const current = lines[line];
  if (current === undefined) return md;
  lines[line] = current.replace(
    /^([-*]) \[([ xX])\] /,
    (_, dash: string, mark: string) => `${dash} [${mark === ' ' ? 'x' : ' '}] `,
  );
  return lines.join('\n');
}

/** Plain-text preview for lists: markers removed, first lines joined. */
export function preview(md: string, max = 140): string {
  const text = md
    .split('\n')
    .map((l) =>
      l
        .replace(LINE_PREFIX, '')
        .replace(/\*\*|\*/g, '')
        .trim(),
    )
    .filter(Boolean)
    .join(' · ');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** A title for an untitled note: its first non-empty line. */
export function derivedTitle(md: string): string {
  const first = md.split('\n').find((l) => l.trim());
  return first
    ? first
        .replace(LINE_PREFIX, '')
        .replace(/\*\*|\*/g, '')
        .trim()
        .slice(0, 120)
    : '';
}
