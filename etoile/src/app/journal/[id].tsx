import { useLocalSearchParams } from 'expo-router';

import { JournalEntryScreen } from '@/features/journal/JournalEntryScreen';

export default function JournalEntryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <JournalEntryScreen key={id} id={id} />;
}
