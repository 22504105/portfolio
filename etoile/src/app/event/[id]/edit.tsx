import { Redirect, useLocalSearchParams } from 'expo-router';

import { EventForm } from '@/features/events/EventForm';
import { useOccurrence } from '@/features/events/EventDetailsScreen';

export default function EventEditRoute() {
  const { id, occ } = useLocalSearchParams<{ id: string; occ?: string }>();
  const data = useOccurrence(id, occ);
  if (!data?.occurrence) return <Redirect href="/calendar" />;
  return (
    <EventForm
      key={`${id}:${data.occurrence.originalStartAt}`}
      mode="edit"
      event={data.event}
      occurrence={data.occurrence}
    />
  );
}
