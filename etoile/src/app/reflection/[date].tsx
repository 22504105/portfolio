import { Redirect, useLocalSearchParams } from 'expo-router';

import { isDay } from '@/domain/dates';
import { ReflectionScreen } from '@/features/reflection/ReflectionScreen';

export default function ReflectionRoute() {
  const { date } = useLocalSearchParams<{ date: string }>();
  if (!date || !isDay(date)) return <Redirect href="/calendar" />;
  return <ReflectionScreen key={date} date={date} />;
}
