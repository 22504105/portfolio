import { Redirect, useLocalSearchParams } from 'expo-router';

import { CreateScreen } from '@/features/quick-create/CreateScreen';
import { isQuickCreateKind } from '@/features/quick-create/items';

export default function CreateRoute() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  if (!isQuickCreateKind(kind)) return <Redirect href="/" />;
  return <CreateScreen kind={kind} />;
}
