import { useLocalSearchParams } from 'expo-router';

import { NoteScreen } from '@/features/notes/NoteScreen';

export default function NoteRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <NoteScreen key={id} id={id} />;
}
