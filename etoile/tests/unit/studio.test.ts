import { createAutosaver } from '@/domain/autosave';
import {
  applyFormat,
  continueList,
  derivedTitle,
  parseInline,
  parseMarkdown,
  preview,
  toggleChecklist,
} from '@/domain/markdown';
import { groupByStatus, projectProgress } from '@/domain/projects';

describe('projectProgress (SPEC §5.9)', () => {
  const tasks = [
    { status: 'completed' as const },
    { status: 'todo' as const },
    { status: 'in_progress' as const },
    { status: 'cancelled' as const },
  ];
  it('counts completed of non-cancelled tasks', () => {
    expect(projectProgress('tasks', tasks, [])).toEqual({ done: 1, total: 3, ratio: 1 / 3 });
  });
  it('counts completed milestones', () => {
    expect(
      projectProgress('milestones', tasks, [{ completedAt: 'x' }, { completedAt: null }]),
    ).toEqual({ done: 1, total: 2, ratio: 0.5 });
  });
  it('returns null when there is nothing to count (not 0%)', () => {
    expect(projectProgress('tasks', [{ status: 'cancelled' }], [])).toBeNull();
    expect(projectProgress('milestones', tasks, [])).toBeNull();
  });
  it('groups tasks into Kanban columns by status and order', () => {
    const board = groupByStatus([
      { id: 'b', status: 'todo', sortOrder: 2 },
      { id: 'a', status: 'todo', sortOrder: 1 },
      { id: 'c', status: 'completed', sortOrder: 0 },
      { id: 'x', status: 'cancelled', sortOrder: 0 },
    ]);
    expect(board.todo.map((t) => t.id)).toEqual(['a', 'b']);
    expect(board.completed.map((t) => t.id)).toEqual(['c']);
    expect(board.in_progress).toEqual([]);
  });
});

describe('Markdown toolbar', () => {
  it('wraps and unwraps bold / italic, or inserts a pair at the cursor', () => {
    const bold = applyFormat('make it bold', { start: 8, end: 12 }, 'bold');
    expect(bold).toEqual({ text: 'make it **bold**', selection: { start: 10, end: 14 } });
    expect(applyFormat(bold.text, bold.selection, 'bold').text).toBe('make it bold');
    expect(applyFormat('ab', { start: 1, end: 1 }, 'italic')).toEqual({
      text: 'a**b',
      selection: { start: 2, end: 2 },
    });
  });

  it('sets, replaces and removes line prefixes on every selected line', () => {
    const text = 'milk\nbread';
    const list = applyFormat(text, { start: 0, end: text.length }, 'checklist');
    expect(list.text).toBe('- [ ] milk\n- [ ] bread');
    expect(applyFormat(list.text, { start: 0, end: list.text.length }, 'checklist').text).toBe(
      text,
    );
    expect(applyFormat(list.text, { start: 0, end: list.text.length }, 'numbered').text).toBe(
      '1. milk\n2. bread',
    );
    expect(applyFormat('Title', { start: 2, end: 2 }, 'heading').text).toBe('## Title');
  });

  it('continues lists on Enter and ends them on an empty item', () => {
    expect(continueList('- [x] milk', '- [x] milk\n')).toBe('- [x] milk\n- [ ] ');
    expect(continueList('2. two', '2. two\n')).toBe('2. two\n3. ');
    expect(continueList('- a\n- ', '- a\n- \n')).toBe('- a\n');
    expect(continueList('plain', 'plain\n')).toBeNull();
  });
});

describe('Markdown read mode', () => {
  it('parses headings, lists, checklists and inline styles', () => {
    const blocks = parseMarkdown(
      '## Plan\n- [ ] milk\n- [x] **bread**\n1. one\n- dash\nText *soft*\n',
    );
    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'checklist',
      'checklist',
      'numbered',
      'bullet',
      'paragraph',
      'blank',
    ]);
    expect(blocks[2]).toMatchObject({ checked: true, line: 2 });
    expect(parseInline('a **b** *c* d')).toEqual([
      { text: 'a ', bold: false, italic: false },
      { text: 'b', bold: true, italic: false },
      { text: ' ', bold: false, italic: false },
      { text: 'c', bold: false, italic: true },
      { text: ' d', bold: false, italic: false },
    ]);
  });

  it('toggles exactly one checklist line', () => {
    const md = '- [ ] a\n- [x] b\ntext';
    expect(toggleChecklist(md, 0)).toBe('- [x] a\n- [x] b\ntext');
    expect(toggleChecklist(md, 1)).toBe('- [ ] a\n- [ ] b\ntext');
    expect(toggleChecklist(md, 2)).toBe(md);
  });

  it('makes previews and titles from the body', () => {
    expect(preview('## Plan\n- [ ] **milk**\n\nmore', 100)).toBe('Plan · milk · more');
    expect(derivedTitle('\n\n# Big idea\nrest')).toBe('Big idea');
  });
});

describe('autosave (SPEC §12.2)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('debounces changes and saves only the latest text', () => {
    const save = jest.fn();
    const autosave = createAutosaver({ save, delay: 800 });
    autosave.change('a');
    autosave.change('ab');
    jest.advanceTimersByTime(799);
    expect(save).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenLastCalledWith('ab');
    expect(autosave.status()).toBe('saved');
  });

  it('never loses text when the screen is left or the app goes to background (flush)', () => {
    const saved: string[] = [];
    const autosave = createAutosaver({ save: (v: string) => saved.push(v), delay: 800 });
    autosave.change('typed just now');
    autosave.flush(); // blur / background / unmount, before the debounce fires
    expect(saved).toEqual(['typed just now']);
    jest.advanceTimersByTime(2000);
    expect(saved).toEqual(['typed just now']); // no duplicate save
    autosave.dispose();
    expect(saved).toHaveLength(1);
  });

  it('keeps the text and retries when a save fails', () => {
    let fail = true;
    const save = jest.fn((v: string) => {
      if (fail) throw new Error('disk');
      return v;
    });
    const statuses: string[] = [];
    const autosave = createAutosaver({ save, delay: 100, onStatus: (s) => statuses.push(s) });
    autosave.change('precious');
    jest.advanceTimersByTime(100);
    expect(autosave.status()).toBe('error');
    fail = false;
    autosave.flush();
    expect(save).toHaveBeenLastCalledWith('precious');
    expect(autosave.status()).toBe('saved');
    expect(statuses).toEqual(['pending', 'saving', 'error', 'saving', 'saved']);
  });
});
