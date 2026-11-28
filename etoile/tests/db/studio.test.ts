import { createTestContext, createTestDb } from '../helpers/db';
import { projectProgress } from '@/domain/projects';

function setup() {
  const { db, sqlite } = createTestDb();
  return { db, sqlite, ...createTestContext(db) };
}

describe('projects and milestones', () => {
  it('project tasks are ordinary tasks; progress follows the chosen method', () => {
    const { repos } = setup();
    const project = repos.projects.create({ name: 'Magazine', deadline: '2026-12-12' });
    const a = repos.tasks.create({ title: 'Layout', date: '2026-11-28', projectId: project.id });
    repos.tasks.create({ title: 'Print', projectId: project.id });
    repos.tasks.complete(a.id);
    const tasks = repos.projects.tasks(project.id);
    expect(tasks).toHaveLength(2);
    expect(repos.tasks.listForDay('2026-11-28').map((t) => t.title)).toEqual(['Layout']);
    expect(projectProgress('tasks', tasks, [])).toMatchObject({ done: 1, total: 2 });

    const m1 = repos.milestones.add({ projectId: project.id, title: 'Draft' });
    repos.milestones.add({ projectId: project.id, title: 'Final' });
    repos.milestones.setDone(m1.id, true);
    const milestones = repos.milestones.list(project.id);
    expect(projectProgress('milestones', tasks, milestones)).toMatchObject({ done: 1, total: 2 });
  });

  it('the deadline appears in the calendar query automatically', () => {
    const { repos } = setup();
    repos.projects.create({ name: 'Magazine', deadline: '2026-12-12', status: 'in_progress' });
    expect(repos.deadlines.listBetween('2026-12-01', '2026-12-31')).toEqual([
      expect.objectContaining({ kind: 'project', title: 'Magazine', date: '2026-12-12' }),
    ]);
  });
});

describe('notes', () => {
  it('autosave updates, pin / archive / duplicate, tags, search and sort', () => {
    const { repos } = setup();
    const a = repos.notes.create({ title: 'Groceries', bodyMd: '- [ ] milk' });
    const b = repos.notes.create({ title: 'Essay', bodyMd: 'Typography and **grids**' });
    repos.notes.update(a.id, { bodyMd: '- [ ] milk\n- [ ] bread' });
    repos.notes.setTags(a.id, ['home', 'Weekly', 'home']);
    repos.notes.setPinned(b.id, true);

    expect(repos.notes.tagsOf(a.id)).toEqual(['home', 'Weekly']);
    expect(repos.notes.list().map((n) => n.title)).toEqual(['Essay', 'Groceries']); // pinned first
    expect(repos.notes.list({ query: 'bread' }).map((n) => n.id)).toEqual([a.id]);
    expect(repos.notes.list({ tag: 'home' }).map((n) => n.id)).toEqual([a.id]);
    expect(repos.notes.list({ sort: 'title' }).map((n) => n.title)).toEqual(['Essay', 'Groceries']);

    repos.notes.setTags(a.id, ['weekly']); // case-insensitive reuse, "home" removed
    expect(repos.notes.tagsOf(a.id)).toEqual(['Weekly']);
    repos.notes.setTags(a.id, ['Weekly', 'home']); // revives the removed link
    expect(repos.notes.tagsOf(a.id)).toEqual(['home', 'Weekly']);

    const copy = repos.notes.duplicate(a.id)!;
    expect(copy.bodyMd).toBe('- [ ] milk\n- [ ] bread');
    expect(repos.notes.tagsOf(copy.id)).toEqual(['home', 'Weekly']);

    repos.notes.setArchived(a.id, true);
    expect(repos.notes.list().map((n) => n.id)).not.toContain(a.id);
    expect(repos.notes.list({ archived: true }).map((n) => n.id)).toEqual([a.id]);
  });

  it('a save after delete does not resurrect the note', () => {
    const { repos } = setup();
    const n = repos.notes.create({ bodyMd: 'x' });
    repos.notes.remove(n.id);
    expect(repos.notes.update(n.id, { bodyMd: 'late autosave' })).toBeUndefined();
    repos.notes.restore(n.id);
    expect(repos.notes.get(n.id)?.bodyMd).toBe('x');
  });
});

describe('journal', () => {
  it('filters by tag, mood, date range and text, newest first', () => {
    const { repos } = setup();
    const e1 = repos.journal.create({ entryDate: '2026-11-20', mood: 2, bodyMd: 'Rainy day' });
    const e2 = repos.journal.create({ entryDate: '2026-11-27', mood: 5, title: 'Paris' });
    repos.journal.setTags(e2.id, ['travel']);
    expect(repos.journal.list().map((e) => e.id)).toEqual([e2.id, e1.id]);
    expect(repos.journal.list({ tag: 'travel' }).map((e) => e.id)).toEqual([e2.id]);
    expect(repos.journal.list({ mood: 2 }).map((e) => e.id)).toEqual([e1.id]);
    expect(repos.journal.list({ from: '2026-11-25' }).map((e) => e.id)).toEqual([e2.id]);
    expect(repos.journal.list({ query: 'rainy' }).map((e) => e.id)).toEqual([e1.id]);
  });
});

describe('idea conversion (SPEC §12.4)', () => {
  it.each(['note', 'task', 'project'] as const)(
    'into a %s: creates it, links it and archives the idea — once',
    (target) => {
      const { repos } = setup();
      const idea = repos.ideas.create({
        title: 'Zine about type',
        body: 'Risograph',
        ideaType: 'design',
      });
      const result = repos.ideas.convert(idea.id, target)!;
      const stored = repos.ideas.get(idea.id)!;
      expect(stored).toMatchObject({ convertedToType: target, convertedToId: result.id });
      expect(stored.archivedAt).not.toBeNull();
      expect(repos.ideas.list().map((i) => i.id)).not.toContain(idea.id);

      if (target === 'note')
        expect(repos.notes.get(result.id)).toMatchObject({
          title: 'Zine about type',
          bodyMd: 'Risograph',
        });
      if (target === 'task')
        expect(repos.tasks.get(result.id)).toMatchObject({
          title: 'Zine about type',
          date: null,
          description: 'Risograph',
        });
      if (target === 'project')
        expect(repos.projects.get(result.id)).toMatchObject({ name: 'Zine about type' });

      // No duplication: converting again returns the same entity.
      expect(repos.ideas.convert(idea.id, 'note')).toEqual(result);
      expect(repos.notes.list()).toHaveLength(target === 'note' ? 1 : 0);
    },
  );
});

describe('attachments', () => {
  it('belong to one entity and are soft deleted with Undo', () => {
    const { repos } = setup();
    const note = repos.notes.create({});
    const a = repos.attachments.add({
      entityType: 'note',
      entityId: note.id,
      localUri: 'file:///docs/attachments/a.jpg',
      mimeType: 'image/jpeg',
      width: 800,
      height: 600,
    });
    expect(repos.attachments.list('note', note.id)).toHaveLength(1);
    repos.attachments.remove(a.id);
    expect(repos.attachments.list('note', note.id)).toHaveLength(0);
    repos.attachments.restore(a.id);
    expect(repos.attachments.list('note', note.id)).toHaveLength(1);
    expect(() =>
      repos.attachments.add({
        entityType: 'unknown' as 'note',
        entityId: 'x',
        localUri: 'f',
        mimeType: 'image/png',
      }),
    ).toThrow();
  });
});
