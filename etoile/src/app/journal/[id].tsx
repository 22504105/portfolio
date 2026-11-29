import { useLocalSearchParams } from 'expo-router';

import { JournalEntryScreen } from '@/features/journal/JournalEntryScreen';
import { SectionGate } from '@/features/lock/LockProvider';

export default function JournalEntryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <SectionGate section="journal">
      <JournalEntryScreen key={id} id={id} />
    </SectionGate>
  );
}
