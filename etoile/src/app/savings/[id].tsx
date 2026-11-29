import { useLocalSearchParams } from 'expo-router';

import { SavingsGoalScreen } from '@/features/finance/SavingsScreens';
import { SectionGate } from '@/features/lock/LockProvider';

export default function SavingsGoalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <SectionGate section="finance">
      <SavingsGoalScreen id={id} />
    </SectionGate>
  );
}
