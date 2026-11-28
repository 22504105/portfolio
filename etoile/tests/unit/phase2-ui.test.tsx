import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ReorderableList } from '@/components/ui';
import { buildAgenda, dayMarkers } from '@/domain/agenda';
import { fromWall, toWall } from '@/domain/recurrence';
import { defaultEventForm, eventFormToInput, eventToForm } from '@/features/events/eventValues';
import { describeRRule } from '@/features/recurrence/RecurrencePicker';
import { taskToForm } from '@/features/tasks/taskValues';
import { ThemeProvider } from '@/theme';
import { eventFormSchema } from '@/validation';

const BERLIN = 'Europe/Berlin';
const iso = (day: string, h: number, m = 0) =>
  new Date(fromWall({ day, hour: h, minute: m }, BERLIN)).toISOString();

describe('buildAgenda', () => {
  const base = {
    from: '2026-11-28',
    to: '2026-11-29',
    timeZone: BERLIN,
    rangeStartIso: iso('2026-11-28', 0),
    rangeEndIso: iso('2026-11-30', 0),
  };

  it('groups occurrences, timed and untimed tasks and deadlines by day', () => {
    const days = buildAgenda({
      ...base,
      events: [
        {
          id: 'e1',
          title: 'Party',
          description: null,
          location: 'Loft',
          allDay: false,
          startAt: iso('2026-11-28', 22),
          endAt: iso('2026-11-29', 2),
          timezone: BERLIN,
          categoryId: null,
          color: null,
          rrule: null,
        },
        {
          id: 'e2',
          title: 'Trip',
          description: null,
          location: null,
          allDay: true,
          startAt: '2026-11-29T00:00:00.000Z',
          endAt: '2026-11-30T00:00:00.000Z',
          timezone: BERLIN,
          categoryId: null,
          color: null,
          rrule: null,
        },
      ],
      exceptions: [],
      tasks: [
        {
          id: 't1',
          title: 'Call',
          date: '2026-11-28',
          startAt: iso('2026-11-28', 9),
          endAt: null,
          durationMinutes: null,
          status: 'todo',
          priority: 'medium',
          sortOrder: 0,
          rrule: null,
        },
        {
          id: 't2',
          title: 'Read',
          date: '2026-11-28',
          startAt: null,
          endAt: null,
          durationMinutes: null,
          status: 'todo',
          priority: 'low',
          sortOrder: 1,
          rrule: null,
        },
        {
          id: 't3',
          title: 'Gone',
          date: '2026-11-28',
          startAt: null,
          endAt: null,
          durationMinutes: null,
          status: 'cancelled',
          priority: 'low',
          sortOrder: 2,
          rrule: null,
        },
      ],
      deadlines: [{ kind: 'project', id: 'p1', title: 'Portfolio', date: '2026-11-29' }],
    });
    const sat = days.get('2026-11-28')!;
    const sun = days.get('2026-11-29')!;
    expect(sat.timed.map((e) => e.title)).toEqual(['Call', 'Party']);
    const call = sat.timed[0];
    expect(Date.parse(call.endAt) - Date.parse(call.startAt)).toBe(30 * 60_000); // default length
    expect(sat.untimed.map((t) => t.title)).toEqual(['Read']);
    expect(sun.timed.map((e) => e.title)).toEqual(['Party']); // overnight
    expect(sun.allDay.map((e) => e.title)).toEqual(['Trip']);
    expect(dayMarkers(sun)).toEqual(['event', 'projectDeadline']);
    expect(dayMarkers(sat)).toEqual(['event', 'task']);
  });
});

describe('describeRRule', () => {
  it('summarises the supported rules in words', () => {
    expect(describeRRule(null)).toBe('Never');
    expect(describeRRule('FREQ=DAILY')).toBe('Every day');
    expect(describeRRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=5')).toMatch(
      /^Every 2 weeks · Mon, Wed · 5 times$/,
    );
    expect(describeRRule('FREQ=MONTHLY;UNTIL=20261231')).toMatch(/^Every month · until/);
  });
});

describe('event form values', () => {
  it('starts at the tapped slot with the default length, across midnight if needed', () => {
    const v = defaultEventForm({ date: '2026-11-28', time: '23:30' }, '2026-11-27', new Date(), 60);
    expect(v).toMatchObject({
      startDay: '2026-11-28',
      startTime: '23:30',
      endDay: '2026-11-29',
      endTime: '00:30',
    });
  });

  it('converts wall time in the event zone and stores all-day as plain dates', () => {
    const timed = eventFormSchema.parse({
      ...defaultEventForm({ date: '2026-03-30', time: '09:00' }, '2026-03-30', new Date(), 60),
      title: 'Lecture',
    });
    const input = eventFormToInput(timed, BERLIN);
    expect(input.startAt).toBe('2026-03-30T07:00:00.000Z'); // 09:00 CEST
    expect(input.timezone).toBe(BERLIN);
    const allDay = eventFormToInput({ ...timed, allDay: true, endDay: '2026-03-31' }, BERLIN);
    expect([allDay.startAt, allDay.endAt]).toEqual([
      '2026-03-30T00:00:00.000Z',
      '2026-04-01T00:00:00.000Z',
    ]);
  });

  it('round-trips an occurrence through the form', () => {
    const event = {
      title: 'Lecture',
      allDay: false,
      location: 'Room 4',
      description: null,
      categoryId: null,
      rrule: 'FREQ=WEEKLY',
    };
    const form = eventToForm(
      event,
      { startAt: iso('2026-11-28', 9), endAt: iso('2026-11-28', 10, 30) },
      BERLIN,
    );
    expect(form).toMatchObject({
      startDay: '2026-11-28',
      startTime: '09:00',
      endTime: '10:30',
      location: 'Room 4',
    });
    expect(eventFormSchema.safeParse({ ...form, endTime: '08:00' }).success).toBe(false);
    expect(toWall(eventFormToInput(form, BERLIN).endAt, BERLIN).hour).toBe(10);
  });
});

describe('task form values for editing', () => {
  it('maps the date to Today / Tomorrow / Pick / Inbox', () => {
    const base = {
      title: 'A',
      startAt: null,
      durationMinutes: null,
      priority: 'low' as const,
      categoryId: null,
      description: null,
      rrule: null,
      projectId: null,
    };
    expect(taskToForm({ ...base, date: '2026-11-28' }, '2026-11-28').dateMode).toBe('today');
    expect(taskToForm({ ...base, date: '2026-11-29' }, '2026-11-28').dateMode).toBe('tomorrow');
    expect(taskToForm({ ...base, date: '2026-12-10' }, '2026-11-28')).toMatchObject({
      dateMode: 'pick',
      pickedDate: '2026-12-10',
    });
    expect(taskToForm({ ...base, date: null }, '2026-11-28').dateMode).toBe('inbox');
  });
});

describe('ReorderableList', () => {
  it('offers move up / move down to screen readers', async () => {
    const onReorder = jest.fn();
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}>
        <GestureHandlerRootView>
          <ThemeProvider scheme="light">
            <ReorderableList
              testID="list"
              items={['a', 'b', 'c']}
              keyOf={(x) => x}
              onReorder={onReorder}
              renderItem={(x) => <Text testID={`row-${x}`}>{x}</Text>}
            />
          </ThemeProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>,
    );
    const middle = screen.getByTestId('list-row-1');
    const actions = (middle.props.accessibilityActions as { name: string }[]).map((a) => a.name);
    expect(actions).toEqual(['moveUp', 'moveDown']);
    await fireEvent(middle, 'accessibilityAction', { nativeEvent: { actionName: 'moveDown' } });
    expect(onReorder).toHaveBeenCalledWith(1, 2);
    const first = screen.getByTestId('list-row-0');
    expect((first.props.accessibilityActions as { name: string }[]).map((a) => a.name)).toEqual([
      'moveDown',
    ]);
  });
});
