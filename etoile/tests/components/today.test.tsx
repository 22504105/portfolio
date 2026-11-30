import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Habit, Task } from '@/db/repositories';
import { HabitLogSheet } from '@/features/today/HabitLogSheet';
import {
  HabitsSection,
  LaterSection,
  TasksSection,
  UpcomingSection,
} from '@/features/today/sections';
import { ThemeProvider } from '@/theme';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderThemed(ui: ReactElement) {
  return await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider scheme="light">{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );
}

const task = (over: Partial<Task>): Task =>
  ({
    id: 't1',
    userId: 'guest',
    title: 'Review lecture notes',
    description: null,
    status: 'todo',
    priority: 'medium',
    date: '2026-11-28',
    startAt: null,
    endAt: null,
    durationMinutes: null,
    projectId: null,
    goalId: null,
    goalMilestoneId: null,
    categoryId: null,
    seriesId: null,
    rrule: null,
    sortOrder: 0,
    completedAt: null,
    createdAt: '2026-11-28T08:00:00.000Z',
    updatedAt: '2026-11-28T08:00:00.000Z',
    deletedAt: null,
    version: 1,
    ...over,
  }) as Task;

const habit = (over: Partial<Habit>): Habit =>
  ({
    id: 'h1',
    userId: 'guest',
    name: 'Water',
    icon: 'water',
    color: 'misty',
    categoryId: null,
    trackingType: 'count',
    targetQuantity: 8,
    unit: 'glasses',
    frequencyType: 'daily',
    weekdays: null,
    timesPerWeek: null,
    reminderTime: null,
    startDate: '2026-11-01',
    archivedAt: null,
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
    deletedAt: null,
    version: 1,
    ...over,
  }) as Habit;

beforeEach(() => mockPush.mockClear());

describe('TasksSection', () => {
  it('shows an inviting empty state for a new user that opens the task form for today', async () => {
    await renderThemed(
      <TasksSection tasks={[]} onToggle={jest.fn()} categoryName={() => undefined} />,
    );
    expect(screen.getByTestId('today-tasks-empty')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add your first task' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/create/[kind]',
      params: { kind: 'task', date: 'today' },
    });
  });

  it('does not claim there are no tasks when today has timed ones (they are in Schedule)', async () => {
    await renderThemed(
      <TasksSection
        tasks={[]}
        scheduledCount={1}
        onToggle={jest.fn()}
        categoryName={() => undefined}
      />,
    );
    expect(screen.queryByText('No tasks yet — what would you like to achieve today?')).toBeNull();
    expect(screen.queryByTestId('today-add-first-task')).toBeNull();
    expect(screen.getByTestId('today-tasks-scheduled')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('today-add-task'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/create/[kind]',
      params: { kind: 'task', date: 'today' },
    });
  });

  it('completes a task from its circle and shows high priority as a chip', async () => {
    const onToggle = jest.fn();
    await renderThemed(
      <TasksSection
        tasks={[
          task({ priority: 'high' }),
          task({ id: 't2', title: 'Done one', status: 'completed' }),
        ]}
        onToggle={onToggle}
        categoryName={() => undefined}
      />,
    );
    expect(screen.getByText('1 of 2 completed')).toBeTruthy();
    expect(screen.getByText('High')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Complete Review lecture notes' }));
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }), true);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Complete Done one' }));
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ id: 't2' }), false);
  });
});

describe('HabitsSection', () => {
  it('offers suggestions to a brand-new user that prefill the habit form', async () => {
    await renderThemed(
      <HabitsSection habits={[]} hasAnyHabit={false} onToggle={jest.fn()} onLog={jest.fn()} />,
    );
    await fireEvent.press(screen.getByTestId('today-suggestion-read'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/create/[kind]',
      params: { kind: 'habit', name: 'Read 20 pages' },
    });
  });

  it('toggles a done habit in one tap and opens the stepper for a count habit', async () => {
    const onToggle = jest.fn();
    const onLog = jest.fn();
    const read = {
      habit: habit({ id: 'h2', name: 'Read', trackingType: 'done', icon: 'book' }),
      log: undefined,
      done: false,
    };
    const water = { habit: habit({}), log: undefined, done: false };
    await renderThemed(
      <HabitsSection habits={[read, water]} hasAnyHabit onToggle={onToggle} onLog={onLog} />,
    );
    expect(screen.getByText('0 of 2 done today')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Read, not done' }));
    expect(onToggle).toHaveBeenCalledWith(read);
    expect(screen.getByText('0/8')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('today-habit-h1'));
    expect(onLog).toHaveBeenCalledWith(water);
  });
});

describe('HabitLogSheet', () => {
  it('steps the quantity and saves it; Mark complete saves the target', async () => {
    const onSave = jest.fn();
    const onClose = jest.fn();
    const water = habit({});
    await renderThemed(
      <HabitLogSheet habit={water} initial={5} onSave={onSave} onClose={onClose} />,
    );
    expect(screen.getByTestId('habit-log-value')).toHaveTextContent('5 glasses');
    await fireEvent.press(screen.getByTestId('habit-log-plus'));
    await fireEvent.press(screen.getByTestId('habit-log-save'));
    expect(onSave).toHaveBeenLastCalledWith(water, 6);
    await fireEvent.press(screen.getByTestId('habit-log-complete'));
    expect(onSave).toHaveBeenLastCalledWith(water, 8);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('LaterSection', () => {
  it('names the phase instead of showing placeholder data', async () => {
    await renderThemed(<LaterSection title="Quick note" body="Soon." phase="3" />);
    expect(screen.getByText('✦ Coming in Phase 3')).toBeTruthy();
  });
});

describe('Phase 4 links from Today', () => {
  beforeEach(() => mockPush.mockClear());

  it('long-pressing a habit opens its statistics', async () => {
    const water = { habit: habit({}), log: undefined, done: false };
    await renderThemed(
      <HabitsSection habits={[water]} hasAnyHabit onToggle={() => {}} onLog={() => {}} />,
    );
    await fireEvent(screen.getByTestId('today-habit-h1'), 'longPress');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/habit/[id]', params: { id: 'h1' } });
  });

  it('opens a goal or project from its upcoming deadline', async () => {
    await renderThemed(
      <UpcomingSection
        day="2026-11-28"
        deadlines={[
          { kind: 'goal', id: 'g1', title: 'Portfolio', date: '2026-11-30' },
          { kind: 'project', id: 'p1', title: 'Magazine', date: '2026-11-28' },
        ]}
      />,
    );
    await fireEvent.press(screen.getByTestId('today-deadline-g1'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/goal/[id]', params: { id: 'g1' } });
    await fireEvent.press(screen.getByTestId('today-deadline-p1'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/project/[id]', params: { id: 'p1' } });
  });

  it('the log sheet names a past day when logging from the history calendar', async () => {
    await renderThemed(
      <HabitLogSheet
        habit={habit({})}
        initial={0}
        dayLabel="Tuesday, 24 November"
        onSave={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText('Tuesday, 24 November')).toBeTruthy();
  });
});
