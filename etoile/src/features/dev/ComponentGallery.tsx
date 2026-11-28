import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  BottomSheet,
  Button,
  Checkbox,
  Chip,
  EmptyState,
  EntityMarker,
  IconButton,
  ListRow,
  ProgressBar,
  ProgressRing,
  SearchField,
  SectionHeader,
  SegmentedControl,
  Switch,
  SyncStatusBadge,
  Text,
  TextField,
} from '@/components/ui';
import { makeStyles } from '@/theme';

/**
 * Development-only component gallery (route `/dev/components`, absent from release builds).
 * Used to compare components with design/stitch/29-components and to check the bottom sheet
 * with the keyboard open. Sample text here is never shown to users.
 */
export function ComponentGallery() {
  const styles = useStyles();
  const [sheet, setSheet] = useState(false);
  const [checked, setChecked] = useState(true);
  const [on, setOn] = useState(true);
  const [query, setQuery] = useState('editorial');
  const [segment, setSegment] = useState<'month' | 'week' | 'day'>('month');
  const [title, setTitle] = useState('');

  return (
    <Screen header={<TopBar title="Components" />} testID="dev-components">
      <SectionHeader title="Buttons" />
      <View style={styles.row}>
        <Button label="Default" onPress={() => {}} />
        <Button label="Disabled" onPress={() => {}} disabled />
      </View>
      <View style={styles.row}>
        <Button label="Default" variant="secondary" onPress={() => {}} />
        <Button label="Destructive" variant="destructive" onPress={() => {}} />
      </View>
      <View style={styles.row}>
        <IconButton
          icon={Search}
          variant="outline"
          accessibilityLabel="Search"
          onPress={() => {}}
        />
      </View>

      <SectionHeader title="Navigation" meta="2" />
      <SegmentedControl
        accessibilityLabel="Views"
        segments={[
          { value: 'month', label: 'Month' },
          { value: 'week', label: 'Week' },
          { value: 'day', label: 'Day' },
        ]}
        value={segment}
        onChange={setSegment}
      />

      <SectionHeader title="Inputs & controls" />
      <TextField label="Title" placeholder="e.g. Finish editorial spreads" />
      <TextField label="Title" error="Add a title" placeholder="e.g. Finish editorial spreads" />
      <SearchField value={query} onChangeText={setQuery} />
      <View style={styles.row}>
        <Checkbox checked={checked} onChange={setChecked} label="Checked" />
        <Checkbox checked={false} onChange={() => {}} label="Unchecked" />
      </View>
      <Switch value={on} onValueChange={setOn} label="Switch" />
      <View style={styles.row}>
        <Chip label="All" selected onPress={() => {}} />
        <Chip label="Tasks" onPress={() => {}} />
        <Chip label="Urgent" tone="primary" />
        <Chip label="High" tone="blush" />
      </View>

      <SectionHeader title="Progress" />
      <ProgressBar value={0.62} accessibilityLabel="62%" />
      <ProgressBar value={0.8} tone="sage" accessibilityLabel="80%" />
      <View style={styles.row}>
        <ProgressRing done={3} total={10} />
        <Text variant="label" color="textSecondary">
          3 of 10 done
        </Text>
      </View>

      <SectionHeader title="Entity markers" />
      <View style={styles.row}>
        <EntityMarker kind="event" />
        <EntityMarker kind="task" />
        <EntityMarker kind="projectDeadline" />
        <EntityMarker kind="goalDeadline" />
        <EntityMarker kind="habit" />
      </View>

      <SectionHeader title="Rows" />
      <View>
        <ListRow
          title="Final spreads layout"
          subtitle="Magazine Design · Today"
          leading={
            <Checkbox checked={false} onChange={() => {}} shape="round" accessibilityLabel="Done" />
          }
        />
        <ListRow title="Review with Prof. Moreau" subtitle="Room 304" trailing="10:00" />
      </View>
      <SyncStatusBadge status="failed" onRetry={() => {}} />

      <SectionHeader title="States" />
      <EmptyState
        title="No projects yet"
        action={{ label: 'Create a project', onPress: () => {}, variant: 'primary' }}
      />

      <Button
        label="Open sheet with a field"
        onPress={() => setSheet(true)}
        testID="dev-open-sheet"
      />
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="New task" testID="dev-sheet">
        <TextField
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Finish editorial spreads"
          testID="dev-sheet-title"
        />
        <Button label="Save" onPress={() => setSheet(false)} fullWidth testID="dev-sheet-save" />
      </BottomSheet>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.spacing.sm },
}));
