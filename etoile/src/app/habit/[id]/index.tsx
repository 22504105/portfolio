import { useLocalSearchParams } from 'expo-router';

import { HabitScreen } from '@/features/habits/HabitScreen';

export default function HabitRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <HabitScreen id={id} />;
}
