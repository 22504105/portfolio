import { useLocalSearchParams } from 'expo-router';

import { EventDetailsScreen } from '@/features/events/EventDetailsScreen';

export default function EventRoute() {
  const { id, occ } = useLocalSearchParams<{ id: string; occ?: string }>();
  return <EventDetailsScreen id={id} occ={occ} />;
}
