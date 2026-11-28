import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState, type ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MarkdownEditor } from '@/features/notes/MarkdownEditor';
import { MarkdownView } from '@/features/notes/MarkdownView';
import { ThemeProvider } from '@/theme';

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

describe('MarkdownView', () => {
  it('renders checklist items as checkboxes and reports the tapped line', async () => {
    const onToggle = jest.fn();
    await renderThemed(
      <MarkdownView markdown={'## Plan\n- [ ] milk\n- [x] bread\nText'} onToggle={onToggle} />,
    );
    expect(screen.getByText('Plan')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'bread' })).toBeChecked();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'milk' }));
    expect(onToggle).toHaveBeenCalledWith(1);
  });
});

function EditorHarness({ onValue }: { onValue: (v: string) => void }) {
  const [value, setValue] = useState('milk');
  return (
    <MarkdownEditor
      value={value}
      onChange={(v) => {
        setValue(v);
        onValue(v);
      }}
      placeholder="Body"
      testID="editor"
    />
  );
}

describe('MarkdownEditor', () => {
  it('inserts Markdown from the toolbar at the cursor line', async () => {
    const onValue = jest.fn();
    await renderThemed(<EditorHarness onValue={onValue} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Checklist' }));
    await waitFor(() => expect(onValue).toHaveBeenLastCalledWith('- [ ] milk'));
    await fireEvent.press(screen.getByRole('button', { name: 'Checklist' }));
    await waitFor(() => expect(onValue).toHaveBeenLastCalledWith('milk'));
  });
});
