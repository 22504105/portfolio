import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  BottomSheet,
  Button,
  Checkbox,
  Chip,
  EmptyState,
  ErrorState,
  ProgressRing,
  SectionTabs,
  SegmentedControl,
  SyncStatusBadge,
  Text,
  TextField,
  ToastView,
} from '@/components/ui';
import { ThemeProvider, type ColorScheme } from '@/theme';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderThemed(ui: ReactElement, scheme: ColorScheme = 'light') {
  return await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider scheme={scheme}>{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('Button', () => {
  it('calls onPress and exposes its label to screen readers', async () => {
    const onPress = jest.fn();
    await renderThemed(<Button label="Save" onPress={onPress} testID="save" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire when disabled and reports the disabled state', async () => {
    const onPress = jest.fn();
    await renderThemed(<Button label="Save" onPress={onPress} disabled testID="save" />);
    const button = screen.getByTestId('save');
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
  });

  it.each(['light', 'dark'] as const)('renders in the %s theme', async (scheme) => {
    await renderThemed(<Button label="Save" onPress={() => {}} variant="secondary" />, scheme);
    expect(screen.getByText('Save')).toBeOnTheScreen();
  });
});

describe('Checkbox', () => {
  it('toggles and reports checked state', async () => {
    const onChange = jest.fn();
    await renderThemed(<Checkbox checked={false} onChange={onChange} label="Read 20 pages" />);
    const box = screen.getByRole('checkbox', { name: 'Read 20 pages' });
    expect(box).not.toBeChecked();
    await fireEvent.press(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('TextField', () => {
  it('shows the error under the field', async () => {
    await renderThemed(<TextField label="Title" error="Add a title" testID="title" />);
    expect(screen.getByText('Add a title')).toBeOnTheScreen();
    expect(screen.getByLabelText('Title')).toBeOnTheScreen();
  });
});

describe('ProgressRing', () => {
  it('announces progress in words', async () => {
    await renderThemed(<ProgressRing done={5} total={8} testID="ring" />);
    expect(screen.getByLabelText('5 of 8 done')).toBeOnTheScreen();
    expect(screen.getByText('5/8')).toBeOnTheScreen();
  });
});

describe('EmptyState and ErrorState', () => {
  it('EmptyState renders its action', async () => {
    const onPress = jest.fn();
    await renderThemed(
      <EmptyState
        title="No projects yet"
        action={{ label: 'Create a project', onPress }}
        testID="empty"
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Create a project' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('ErrorState offers a retry', async () => {
    const onRetry = jest.fn();
    await renderThemed(
      <ErrorState title="Something went wrong" onRetry={onRetry} testID="error" />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('Toast', () => {
  it('runs the undo action and hides', async () => {
    const onUndo = jest.fn();
    const onHide = jest.fn();
    await renderThemed(<ToastView toast={{ message: 'Task completed', onUndo }} onHide={onHide} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onHide).toHaveBeenCalled();
  });

  it('hides by itself after its duration', async () => {
    jest.useFakeTimers();
    const onHide = jest.fn();
    await renderThemed(
      <ToastView toast={{ message: 'Saved', durationMs: 1000 }} onHide={onHide} />,
    );
    await act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(onHide).toHaveBeenCalled();
    jest.useRealTimers();
  });
});

describe('Chip, SegmentedControl, SyncStatusBadge', () => {
  it('Chip reports selection', async () => {
    await renderThemed(<Chip label="Tasks" selected onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Tasks' })).toBeSelected();
  });

  it('SegmentedControl switches segments', async () => {
    const onChange = jest.fn();
    await renderThemed(
      <SegmentedControl
        accessibilityLabel="Sections"
        segments={[
          { value: 'a', label: 'Projects' },
          { value: 'b', label: 'Notes' },
        ]}
        value="a"
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByRole('tab', { name: 'Notes' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('SyncStatusBadge shows retry only when sync failed', async () => {
    const onRetry = jest.fn();
    const { rerender } = await renderThemed(<SyncStatusBadge status="saved" onRetry={onRetry} />);
    expect(screen.getByText('Saved')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider scheme="light">
          <SyncStatusBadge status="failed" onRetry={onRetry} />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('BottomSheet', () => {
  it('shows its title and content when open, and closes from the backdrop', async () => {
    const onClose = jest.fn();
    await renderThemed(
      <BottomSheet open onClose={onClose} title="Create" testID="sheet">
        <Text>Task</Text>
      </BottomSheet>,
    );
    expect(screen.getByText('Create')).toBeOnTheScreen();
    expect(screen.getByText('Task')).toBeOnTheScreen();
    // The mocked animation never runs, so the backdrop keeps its initial opacity 0.
    await fireEvent.press(
      screen.getByRole('button', { name: 'Close', includeHiddenElements: true }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('renders nothing while closed', async () => {
    await renderThemed(
      <BottomSheet open={false} onClose={() => {}} title="Create">
        <Text>Task</Text>
      </BottomSheet>,
    );
    expect(screen.queryByText('Create')).toBeNull();
  });
});

describe('SectionTabs', () => {
  it('marks the selected tab and switches sections', async () => {
    const onChange = jest.fn();
    await renderThemed(
      <SectionTabs
        accessibilityLabel="Studio sections"
        tabs={[
          { value: 'overview', label: 'Overview' },
          { value: 'projects', label: 'Projects' },
        ]}
        value="overview"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Overview' })).toBeSelected();
    await fireEvent.press(screen.getByRole('tab', { name: 'Projects' }));
    expect(onChange).toHaveBeenCalledWith('projects');
  });
});
